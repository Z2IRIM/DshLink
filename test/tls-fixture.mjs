// Self-contained TLS fixture for tests: a throwaway CA + server certificate
// packed as PKCS#12. No local machine certificates or private keys are used.
import forge from '../vendor/node-forge/lib/index.js'

export const TEST_TLS_PASSPHRASE = 'lanremote-dev-pass'

function serialNumber(index) {
  return Buffer.from([index]).toString('hex')
}

/**
 * Create an ephemeral CA + server certificate. Keep the returned objects in
 * memory or write them under the test's tmp directory; never reuse them for a
 * real deployment.
 */
export function createTlsFixture({
  passphrase = TEST_TLS_PASSPHRASE,
  commonName = 'DshLink Test Server',
  dnsNames = ['localhost', 'demo.example.test'],
  ipAddresses = ['127.0.0.1'],
} = {}) {
  const caKeys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 })
  const serverKeys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 })
  const now = Date.now()

  const caCert = forge.pki.createCertificate()
  caCert.publicKey = caKeys.publicKey
  caCert.serialNumber = serialNumber(1)
  caCert.validity.notBefore = new Date(now - 24 * 60 * 60 * 1000)
  caCert.validity.notAfter = new Date(now + 5 * 365 * 24 * 60 * 60 * 1000)
  caCert.setSubject([
    { name: 'commonName', value: 'DshLink Test Root CA' },
    { name: 'organizationName', value: 'DshLink Tests' },
  ])
  caCert.setIssuer(caCert.subject.attributes)
  caCert.setExtensions([
    { name: 'basicConstraints', cA: true, critical: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, digitalSignature: true, critical: true },
    { name: 'subjectKeyIdentifier' },
  ])
  caCert.sign(caKeys.privateKey, forge.md.sha256.create())

  const serverCert = forge.pki.createCertificate()
  serverCert.publicKey = serverKeys.publicKey
  serverCert.serialNumber = serialNumber(2)
  serverCert.validity.notBefore = new Date(now - 24 * 60 * 60 * 1000)
  serverCert.validity.notAfter = new Date(now + 366 * 24 * 60 * 60 * 1000)
  serverCert.setSubject([
    { name: 'commonName', value: commonName },
    { name: 'organizationName', value: 'DshLink Tests' },
  ])
  serverCert.setIssuer(caCert.subject.attributes)
  serverCert.setExtensions([
    { name: 'basicConstraints', cA: false, critical: true },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    {
      name: 'subjectAltName',
      altNames: [
        ...dnsNames.map((value) => ({ type: 2, value })),
        ...ipAddresses.map((ip) => ({ type: 7, ip })),
      ],
    },
  ])
  serverCert.sign(caKeys.privateKey, forge.md.sha256.create())

  const p12 = forge.pkcs12.toPkcs12Asn1(serverKeys.privateKey, [serverCert], passphrase, {
    algorithm: '3des',
    count: 2048,
    friendlyName: commonName,
    generateLocalKeyId: true,
  })

  return {
    caPem: forge.pki.certificateToPem(caCert),
    serverCertPem: forge.pki.certificateToPem(serverCert),
    serverKeyPem: forge.pki.privateKeyToPem(serverKeys.privateKey),
    pfx: Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary'),
    passphrase,
  }
}
