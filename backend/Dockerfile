# syntax=docker/dockerfile:1

# Stage 1: Dependency cache + Spring Boot fat-jar build
FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /build

COPY pom.xml ./
RUN mvn -B -ntp dependency:go-offline

COPY src ./src
RUN mvn -B -ntp clean package -DskipTests

# Stage 2: Minimal JRE runtime tuned for GCP e2-small / e2-medium VMs
FROM eclipse-temurin:17-jre-jammy AS runtime
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 insightnest \
    && useradd --system --uid 1001 --gid insightnest --create-home insightnest \
    && mkdir -p /app/storage \
    && chown -R insightnest:insightnest /app

COPY --from=build --chown=insightnest:insightnest /build/target/insightnest-backend-*.jar /app/app.jar

ENV SERVER_PORT=8080 \
    STORAGE_PATH=/app/storage \
    JAVA_OPTS="-XX:+UseG1GC -XX:MaxRAMPercentage=70.0 -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom"

VOLUME ["/app/storage"]
USER insightnest
EXPOSE 8080

HEALTHCHECK --interval=20s --timeout=5s --start-period=60s --retries=5 \
    CMD curl -fsS http://localhost:${SERVER_PORT:-8080}/api/v1/ml/vector-status > /dev/null || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
