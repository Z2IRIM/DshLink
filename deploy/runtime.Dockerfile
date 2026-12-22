# Build from the dshlink plugin root:
#   docker build -f deploy/runtime.Dockerfile -t dshlink-runtime .
#
# The image contains one DSH web profile with dshlink installed. Each container
# must receive its own DSH_HOME volume, runtime token, and workspace mounts.
FROM node:24-bookworm-slim
ARG DSH_VERSION=0.2.2-rc.5

RUN useradd --create-home --uid 10001 dsh
RUN npm install -g pnpm@10 "@deepseek-ai/dsh@${DSH_VERSION}"
COPY --chown=dsh:dsh package.json index.js isolation.js device-auth.js tunnel.js client.js cordis.patch.yml /opt/dshlink/
COPY --chown=dsh:dsh web /opt/dshlink/web
COPY --chown=dsh:dsh vendor /opt/dshlink/vendor
COPY --chown=dsh:dsh locale /opt/dshlink/locale
COPY --chown=dsh:dsh docs /opt/dshlink/docs
COPY --chown=dsh:dsh icon-avatar.webp /opt/dshlink/icon-avatar.webp
COPY deploy/runtime-entrypoint.sh /usr/local/bin/runtime-entrypoint.sh
RUN chmod 755 /usr/local/bin/runtime-entrypoint.sh
USER dsh
ENV DSH_HOME=/home/dsh/.dsh
RUN dsh plugin --profile web add /opt/dshlink
ENTRYPOINT ["/usr/local/bin/runtime-entrypoint.sh"]
