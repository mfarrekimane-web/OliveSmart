# OliveSmart

> A web application for olive orchard monitoring: tree counting, crown segmentation, and olive variety prediction.

[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.x-6db33f?logo=springboot)](https://spring.io/projects/spring-boot)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776ab?logo=python)](https://www.python.org/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ed?logo=docker)](https://docs.docker.com/compose/)

## Overview

OliveSmart brings the main tools for monitoring an olive orchard into one interface. Users sign in with Keycloak, upload an aerial image to count trees, view the orchard inventory and segmentation mask, and request a variety prediction from several close-up photos of the same tree.

The repository contains a React/TypeScript frontend, three Spring Boot application services, three Python workers, and the Docker Compose configuration. Trained model files are supplied separately by the team and are not stored in Git.

## Why OliveSmart?

- **Count olive trees** in an aerial image and display the total and detected bounding boxes.
- **Build an orchard inventory** of parcels and trees in PostgreSQL/PostGIS.
- **Segment tree crowns** with a U-Net/ResNet34 worker and display the resulting mask over the image.
- **Predict an olive variety** from 2 to 8 close-up photos of the same tree. The model predicts Haouzia, Languedoc, or Menara.
- **Centralize sign-in** through Keycloak and OpenID Connect.
- **Automate checks** with Jenkins, parallel tests, and SonarQube analysis.

## Built With

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Leaflet |
| Application services | Java, Spring Boot, Maven |
| AI workers | Python, YOLO, U-Net/ResNet34, PyTorch, gRPC |
| Data | PostgreSQL, PostGIS, MinIO |
| Messaging | RabbitMQ |
| Authentication | Keycloak, OpenID Connect, JWT |
| Containers and web serving | Docker, Docker Compose, Nginx |
| Continuous integration and code quality | Jenkins, SonarQube |
| Performance testing | Apache JMeter |
| Monitoring and dashboards | Prometheus, Grafana |

## Software Architecture

![OliveSmart technical architecture: user interface, application services, AI workers, and shared infrastructure](docs/assets/architecture-olivesmart.png)

The [editable Draw.io diagram](docs/architecture/OliveSmart-architecture.drawio) is also available. It follows the communication paths configured in this branch: the frontend calls the counting and inventory APIs directly, and calls the API Gateway for variety predictions. In local development, Vite runs the frontend separately; it is not a service in `compose.yaml`.

The browser uses REST APIs for counting and inventory. Variety requests go through the API Gateway, which validates the JWT before calling the Python worker over gRPC. RabbitMQ carries counting jobs, MinIO stores files, and PostGIS stores structured data.

**Security limitation in this version:** Keycloak provides the interface sign-in, and the API Gateway validates tokens for the variety routes. The counting and inventory APIs are called directly on their local ports; their access control is not yet aligned with the Gateway. This setup is intended for development and demonstration, not production exposure.

### Table of Contents

- [API Documentation](#api-documentation)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [Screenshots](#screenshots)
- [Video](#video)
- [Continuous Integration (CI)](#continuous-integration-ci)
- [Continuous Delivery (CD) and Deployment](#continuous-delivery-cd-and-deployment)
- [Contributing](#contributing)
- [Contact](#contact)
- [License](#license)

## API Documentation

This repository does not provide one shared Swagger UI for all services. The OpenAPI contract for variety predictions is available in [`varietes/openapi.yaml`](varietes/openapi.yaml). Main REST endpoints include:

| Function | Method and route | Service |
| --- | --- | --- |
| Create a counting job | `POST /api/detections/jobs` | Tree Detection Service |
| Read a job status or result | `GET /api/detections/jobs/{id}` | Tree Detection Service |
| Save an orchard parcel | `PUT /api/inventory/parcels/{parcelId}` | Orchard Inventory Service |
| Save a tree | `PUT /api/inventory/parcels/{parcelId}/trees/{treeId}` | Orchard Inventory Service |
| List a parcel’s trees | `GET /api/inventory/parcels/{parcelId}/trees` | Orchard Inventory Service |
| Read trees as GeoJSON | `GET /api/inventory/parcels/{parcelId}/geojson` | Orchard Inventory Service |
| Request a variety prediction | `POST /api/varieties/predict` | API Gateway |
| Read variety distribution | `GET /api/orchards/{id}/variety-distribution` | API Gateway |

The prediction request uses `multipart/form-data` with `parcelId`, `treeId`, and 2 to 8 JPEG or PNG images. Segmentation details are documented in [`inventaire/README.md`](inventaire/README.md) and [`segmentation/README.md`](segmentation/README.md).

## Getting Started

### Prerequisites

- Git
- Docker Desktop with Docker Compose and the Linux engine running
- Node.js 24 and npm
- Model files from the project team: `best.pt`, `unet_resnet34.pt`, and `olivesmart_varietes_ensemble.joblib`
- Enough memory and disk space for Docker images and AI models

Model files are excluded from Git by `.gitignore` and are not included when someone clones this repository. Download them from the [OliveSmart shared model folder on Google Drive](https://drive.google.com/drive/folders/1i13t36rSbkGQoz7LCPKETim9w_yt2BEk?usp=drive_link), then place them at the paths shown in step 3 below. Make sure each team member has permission to access the folder. Variety prediction may also require the Hugging Face cache configured through `OLIVESMART_HF_CACHE`. Model names and paths can be configured in `.env`.

### Installation

1. Clone the repository and enter its directory:

   ```bash
   git clone https://github.com/mfarrekimane-web/OliveSmart.git
   cd OliveSmart
   ```

2. Create the environment file:

   ```bash
   cp .env.example .env
   ```

   In PowerShell, use `Copy-Item .env.example .env`. Set `KEYCLOAK_ADMIN_PASSWORD` in `.env`. Do not commit this file or put real secrets in it.

3. Place the trained models at these paths:

   ```text
   modeles/best.pt
   modeles/unet_resnet34.pt
   modeles/varietes/olivesmart_varietes_ensemble.joblib
   ```

4. Start all services, including the Varieties worker:

   ```bash
   docker compose --profile varietes up --build -d
   ```

   If the Varieties model is unavailable, start the other services with `docker compose up --build -d`.

5. Install frontend dependencies and start Vite:

   ```bash
   cd frontend
   npm ci
   npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
   ```

6. Open [http://127.0.0.1:5173](http://127.0.0.1:5173) and sign in through Keycloak. See [`auth/keycloak/README.md`](auth/keycloak/README.md) for the demo account setup.

To stop the Docker services, run `docker compose --profile varietes down`. This keeps the data volumes. Adding `-v` removes them.

### Local Services

| Service | Host address | Purpose |
| --- | --- | --- |
| Vite frontend | `127.0.0.1:5173` | User interface |
| Tree Detection Service | `127.0.0.1:8081` | Counting jobs |
| Orchard Inventory Service | `127.0.0.1:8082` | Parcels, trees, GeoJSON, and segmentation |
| API Gateway | `127.0.0.1:8084` | Variety API and JWT validation |
| Keycloak | `127.0.0.1:8180` | OIDC sign-in |
| YOLO worker | `127.0.0.1:50051` | Tree detection and counting |

The Segmentation (`50052`) and Varieties (`50053`) workers, RabbitMQ, MinIO, and PostGIS communicate over the Docker Compose network. `compose.yaml` does not publish their ports to the host.

## Usage

### Start the full application

After setting up `.env` and placing the required model files as described in [Installation](#installation), start the application as follows:

1. **Build the Docker images:**

   ```bash
   docker compose --profile varietes build
   ```

2. **Start the services:**

   ```bash
   docker compose --profile varietes up -d
   ```

3. **Check service status and view logs:**

   ```bash
   docker compose --profile varietes ps
   docker compose logs -f tree-detection-service olive-vision-worker
   docker compose logs -f orchard-inventory-service segmentation-worker
   docker compose logs -f api-gateway varietes-worker
   ```

4. **Start the frontend** in another terminal:

   ```bash
   cd frontend
   npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
   ```

5. **Open the application:** [http://127.0.0.1:5173](http://127.0.0.1:5173). Keycloak is available at [http://127.0.0.1:8180](http://127.0.0.1:8180). Local API addresses are listed under [Local Services](#local-services).

### User workflow

1. **Sign in — Keycloak:** From OliveSmart, choose the sign-in option and authenticate with the demo account configured for the `olivesmart` realm.
2. **Count — aerial image:** Open **Comptage**, select an aerial image, enter the parcel ID, and start the count. The frontend sends the image to the counting service. The job is queued in RabbitMQ, the YOLO worker detects the trees, and the interface polls the job to display the count and bounding boxes.
3. **Inventory — parcel and trees:** After counting completes, the service saves the parcel and detected trees in the inventory. Trees without coordinates appear in the list but cannot be placed on the map.
4. **Segmentation — tree crowns:** In **Couronnes et carte**, load the parcel and request segmentation for the completed counting job. The inventory service calls the U-Net worker over gRPC; the mask is stored in MinIO and displayed over the image.
5. **Variety — close-up photos:** Open **Variétés**, enter the parcel and tree IDs, select 2 to 8 close-up photos of the same olive tree, and request a prediction. The Gateway validates the token, calls the Varieties worker over gRPC, and returns the predicted variety and score.

To stop the Docker services, run `docker compose --profile varietes down`. Database and object-storage volumes are retained.

The screenshots below are taken from the PDF supplied for this README and appear in the same order as in that source document.

## Screenshots

1. OliveSmart landing page and sign-in entry point.

   ![OliveSmart landing page and sign-in](docs/assets/captures-p1-1.jpg)

2. Keycloak sign-in screen.

   ![Keycloak sign-in form](docs/assets/captures-p1-2.jpg)

3. Keycloak form with the demo account name entered; the password is masked.

   ![Demo account entered in Keycloak](docs/assets/captures-p2-1.jpg)

4. Aerial counting result with 154 detected olive trees.

   ![Counting result and detected bounding boxes](docs/assets/captures-p2-2.jpg)

5. **Crowns and Map** view before the segmentation mask is generated.

   ![Inventory and map before segmentation](docs/assets/captures-p3-1.jpg)

6. **Crowns and Map** view after U-Net segmentation.

   ![Crown mask after segmentation](docs/assets/captures-p3-2.jpg)

7. Variety prediction form.

   ![Varieties form](docs/assets/captures-p4-1.png)

8. Variety prediction example: Languedoc.

   ![Languedoc variety prediction](docs/assets/captures-p4-2.jpg)

9. Variety prediction example: Haouzia.

   ![Haouzia variety prediction](docs/assets/captures-p5-1.jpg)

10. Variety prediction example: Menara.

    ![Menara variety prediction](docs/assets/captures-p5-2.jpg)

## Video

[Watch the OliveSmart demonstration](docs/assets/demonstration-olivesmart.mp4)

## Continuous Integration (CI)

The [`Jenkinsfile`](Jenkinsfile) installs React dependencies, builds the frontend, runs test groups in parallel, starts SonarQube analysis, and waits for the Quality Gate. Checks cover the React counting form, the Spring Boot counting service, the Python worker, the map and segmentation, and authentication and varieties.

### Test stages

The Jenkins view below shows the parallel test groups completing successfully.

![Jenkins parallel test stages completed successfully](docs/assets/jenkins-parallel-tests.png)

### SonarQube analysis

The scan and Quality Gate stages are both green in this Jenkins run. The pipeline waits for the Quality Gate before proceeding.

![Jenkins SonarQube analysis and Quality Gate](docs/assets/jenkins-sonarqube-quality-gate.png)

To configure a Jenkins **Pipeline script from SCM** job, select the GitHub repository and the branch to check, and set the script path to `Jenkinsfile`. Expected tool names are `Node 24`, `Maven 3.9`, and `SonarScanner`. The Jenkins SonarQube server must be configured as `OliveSmart SonarQube`. The SonarQube webhook must point to Jenkins at `/sonarqube-webhook/`. Do not commit a SonarQube token.

A successful CI build archives `frontend/dist/**`. The CD stages are described below.

### Optional performance run with JMeter

JMeter runs as a separate, opt-in performance job. The screenshot shows a successful run and its archived HTML report. The main pipeline’s `Performance JMeter` stage is skipped unless `RUN_JMETER` is enabled and its local test credentials and photo fixtures are configured.

![Successful Jenkins JMeter run and archived HTML report](docs/assets/jenkins-jmeter-pipeline.png)

## Continuous Delivery (CD) and Deployment

After CI and a passing SonarQube Quality Gate, the demonstrated `OliveSmart-CD` pipeline builds the frontend and backend Docker images, deploys the Compose stack, and checks service health, Prometheus targets, and the frontend bundle. It archives `deployment-health.json` and the built frontend. These deployment stages run on the supported local Windows Jenkins agent; feature branches that do not enable local CD run the CI stages only.

### Deployment pipeline

This Pipeline Overview shows the successful Docker image build, local deployment, and deployment verification stages.

![Jenkins Pipeline Overview with successful CI and CD stages](docs/assets/jenkins-pipeline-cd-overview.png)

### Prometheus target health

Prometheus scrapes the configured application endpoints. The capture shows the counting service, gateway, inventory service, Keycloak, and Prometheus targets all **UP**.

![Prometheus target health showing all five targets up](docs/assets/prometheus-target-health.png)

### Grafana supervision dashboard

Grafana displays service availability, HTTP request totals and rate, Java CPU and memory, HTTP errors, gRPC duration, and Keycloak login activity. An empty panel means no matching samples were collected for that metric during the selected interval.

![OliveSmart Grafana supervision dashboard](docs/assets/grafana-supervision-dashboard.png)

The local interfaces are available at [Jenkins](http://localhost:8080), [Prometheus](http://localhost:9090), and [Grafana](http://localhost:3000) while the stack is running. Monitoring and deployment settings are defined in `compose.monitoring.yaml`, `compose.deploy.yaml`, `ci/deploy.ps1`, and the `monitoring/` directory.

## Contributing

To propose a change:

1. Create a branch from the latest project branch.
2. Make the changes and run the relevant checks.
3. Open a Pull Request describing the changes and test results.

Do not commit secrets, personal data, or large model weights. Use the documented environment variables and model locations instead.

## Contact

For project questions, contact the team:

- [Imane Mfarrek](mailto:mfarrekimane@gmail.com) — `mfarrekimane@gmail.com`
- [Ouissal Aboussaid](mailto:ouissal.aboussaid@gmail.com) — `ouissal.aboussaid@gmail.com`
- [Ikram Mellakh](mailto:mellakhikram81@gmail.com) — `mellakhikram81@gmail.com`

Technical issues and feature requests can also be submitted through the [OliveSmart GitHub issues](https://github.com/mfarrekimane-web/OliveSmart/issues).

### LinkedIn

- [Imane Mfarrek](https://www.linkedin.com/in/imane-mfarrek-8b9671330)
- [Ikram Mellakh](https://www.linkedin.com/in/ikram-mellakh-931212262)
- [Ouissal Aboussaid](https://www.linkedin.com/in/ouissal-aboussaid-98a56728b)

## License

The source code is distributed under the MIT License. See [`LICENSE`](LICENSE). Model files, datasets, and third-party dependencies remain subject to their own licenses and terms of use.


## Déploiement continu local

Consultez [le guide de déploiement local](docs/deployment.md) pour le frontend conteneurisé, les étapes CD de Jenkins et les vérifications après déploiement.
