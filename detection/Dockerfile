FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY comptage/counting.proto comptage/
COPY detection/pom.xml detection/
COPY detection/src detection/src
RUN mvn -B -f detection/pom.xml package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/detection/target/tree-detection-service.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
