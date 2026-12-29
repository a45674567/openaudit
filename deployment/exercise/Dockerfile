FROM node:24-bookworm-slim
WORKDIR /exercise
COPY --chown=node:node listener.mjs ./
RUN mkdir /alerts /socket && chown node /alerts /socket
USER node
CMD ["node","listener.mjs","serve"]
