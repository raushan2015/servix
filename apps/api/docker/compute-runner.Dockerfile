# Author: RAUSHAN KUMAR CHAUDHARY
FROM node:24-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /workspace
COPY runner.mjs /usr/local/lib/servix/runner.mjs
RUN chmod 0555 /usr/local/lib/servix/runner.mjs
USER 65534:65534
ENTRYPOINT ["node", "/usr/local/lib/servix/runner.mjs"]
