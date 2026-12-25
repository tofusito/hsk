FROM node:24-alpine AS web
WORKDIR /w/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
COPY content /w/content
# The tests play every exercise of every topic, so a broken topic never becomes an image.
RUN npm test && npm run build && chmod -R a+rX dist /w/content

FROM rust:1-alpine AS server
RUN apk add --no-cache musl-dev
WORKDIR /s
COPY server ./
RUN CARGO_PROFILE_TEST_DEBUG=0 CARGO_PROFILE_DEV_DEBUG=0 cargo test --locked \
 && cargo build --release --locked && cp target/release/hsk1 /hsk1 && rm -rf target

FROM alpine:3.23
RUN adduser -D -u 1000 app && mkdir /data && chown app /data
COPY --from=server /hsk1 /usr/local/bin/hsk1
COPY --from=web /w/web/dist /web
COPY --from=web /w/content /content
ENV HSK_ADDR=0.0.0.0:8080 HSK_DB=/data/hsk1.db HSK_PACKS=/content:/data/private HSK_WEB=/web
USER app
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD ["hsk1", "health"]
CMD ["hsk1"]
