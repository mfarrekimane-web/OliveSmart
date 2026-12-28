pipeline {
    agent any

    tools {
        nodejs 'Node 24'
    }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        skipStagesAfterUnstable()
    }

    triggers {
        pollSCM('H/5 * * * *')
    }

    parameters {
        booleanParam(name: 'RUN_JMETER', defaultValue: false, description: 'Tests de charge sur OliveSmart local (Windows)')
        string(
            name: 'OLIVESMART_COUNTING_GRPC_ADDRESS',
            defaultValue: '',
            trim: true,
            description: 'Adresse gRPC du worker accessible depuis Jenkins. Vide pour lancer uniquement les tests du formulaire.'
        )
    }

    stages {
        stage('Recuperer OliveSmart') {
            steps {
                script {
                    def revision = checkout scm
                    env.LOCAL_CD = ((env.BRANCH_NAME ?: revision.GIT_BRANCH) in ['main', 'origin/main', 'refs/heads/main', 'refs/remotes/origin/main', 'feat/monitoring-prometheus-grafana', 'origin/feat/monitoring-prometheus-grafana', 'refs/heads/feat/monitoring-prometheus-grafana', 'refs/remotes/origin/feat/monitoring-prometheus-grafana'] && !env.CHANGE_ID && !isUnix()).toString()
                }
            }
        }

        stage('Installer les dependances React') {
            steps {
                dir('frontend') {
                    script {
                        if (isUnix()) {
                            sh 'node --version'
                            sh 'npm ci --no-audit --no-fund'
                        } else {
                            bat 'node --version'
                            bat 'call npm.cmd ci --no-audit --no-fund'
                        }
                    }
                }
            }
        }

        stage('Compiler React') {
            steps {
                dir('frontend') {
                    script {
                        if (isUnix()) {
                            sh 'npm run build'
                        } else {
                            bat 'call npm.cmd run build'
                        }
                    }
                }
            }
        }

        stage('Tests en parallele') {
            parallel {
                stage('Tester le comptage') {
                    steps {
                        script {
                            if (isUnix()) {
                                sh 'bash ci/test-comptage.sh'
                            } else {
                                bat '"%ProgramFiles%\\Git\\bin\\bash.exe" ci/test-comptage.sh'
                            }
                        }
                    }
                }

                stage('Tester le service de comptage Spring Boot') {
                    tools {
                        maven 'Maven 3.9'
                    }
                    steps {
                        script {
                            if (isUnix()) {
                                sh 'mvn -B -ntp -f detection/pom.xml test'
                            } else {
                                bat 'set "JAVA_HOME=" && call mvn -B -ntp -f detection/pom.xml test'
                            }
                        }
                    }
                    post {
                        always {
                            junit testResults: 'detection/target/surefire-reports/TEST-*.xml', allowEmptyResults: true
                        }
                    }
                }

                stage('Tester le worker Python') {
                    steps {
                        dir('comptage') {
                            script {
                                if (isUnix()) {
                                    sh '''
                                        python3 -m venv .venv
                                        .venv/bin/python -m pip install --disable-pip-version-check 'Pillow>=10'
                                        .venv/bin/python -m unittest discover -s tests -v
                                    '''
                                } else {
                                    bat '''
                                        @echo off
                                        py -3.14 -m venv .venv-windows || exit /b 1
                                        .venv-windows\\Scripts\\python.exe -m pip install --disable-pip-version-check "Pillow>=10" || exit /b 1
                                        .venv-windows\\Scripts\\python.exe -m unittest discover -s tests -v
                                    '''
                                }
                            }
                        }
                    }
                }

                stage('Tester la carte et la segmentation') {
                    steps {
                        script {
                            if (isUnix()) {
                                sh 'bash ci/test-carte-segmentation.sh'
                            } else {
                                bat '"%ProgramFiles%\\Git\\bin\\bash.exe" ci/test-carte-segmentation.sh'
                            }
                        }
                    }
                }

                stage('Tester l\'authentification et les varietes') {
                    steps {
                        script {
                            if (isUnix()) {
                                sh 'bash ci/test-varietes-auth.sh'
                            } else {
                                bat 'set "JAVA_HOME=" && "%ProgramFiles%\\Git\\bin\\bash.exe" ci/test-varietes-auth.sh'
                            }
                        }
                    }
                }

                stage('Verifier la configuration SonarQube') {
                    steps {
                        script {
                            if (isUnix()) {
                                sh 'node --test ci/test-jenkins-sonar.test.mjs ci/test-deployment.test.mjs'
                            } else {
                                bat 'node --test ci/test-jenkins-sonar.test.mjs ci/test-deployment.test.mjs'
                            }
                        }
                    }
                }
            }
        }

        stage('Analyser avec SonarQube') {
            tools {
                maven 'Maven 3.9'
            }
            steps {
                script {
                    def scannerHome = tool 'SonarScanner'
                    def binaries = 'api-gateway/target/classes,detection/target/classes,inventaire/target/classes'
                    def coverageModules = ['api-gateway', 'detection', 'inventaire']
                    def reports = coverageModules.collect { "${it}/target/site/jacoco/jacoco.xml" }.join(',')
                    for (module in coverageModules) {
                        def coverage = "mvn -B -ntp -f ${module}/pom.xml org.jacoco:jacoco-maven-plugin:0.8.13:prepare-agent package org.jacoco:jacoco-maven-plugin:0.8.13:report"
                        if (isUnix()) {
                            sh coverage
                        } else {
                            bat "set \"JAVA_HOME=\" && call ${coverage}"
                        }
                    }
                    withSonarQubeEnv('OliveSmart SonarQube') {
                        if (isUnix()) {
                            sh "\"${scannerHome}/bin/sonar-scanner\" -Dsonar.java.binaries=${binaries} -Dsonar.coverage.jacoco.xmlReportPaths=${reports}"
                        } else {
                            bat "set \"JAVA_HOME=\" && call \"${scannerHome}/bin/sonar-scanner.bat\" -Dsonar.java.binaries=${binaries} -Dsonar.coverage.jacoco.xmlReportPaths=${reports}"
                        }
                    }
                }
            }
        }

        stage('Quality Gate SonarQube') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true
                }
            }
        }
        stage('Construire les images Docker') {
            when { expression { env.LOCAL_CD == 'true' } }
            steps {
                powershell './ci/deploy.ps1 Build'
            }
        }

        stage('Deployer en local') {
            when { expression { env.LOCAL_CD == 'true' } }
            steps {
                powershell './ci/deploy.ps1 Deploy'
            }
        }

        stage('Verifier le deploiement') {
            when { expression { env.LOCAL_CD == 'true' } }
            steps {
                powershell './ci/deploy.ps1 Check'
            }
            post {
                always {
                    archiveArtifacts artifacts: 'deployment-health.json', allowEmptyArchive: true
                }
            }
        }

        stage('Performance JMeter') {
            when { expression { params.RUN_JMETER } }
            steps {
                withCredentials([usernamePassword(credentialsId: 'olivesmart-keycloak-test-local',
                    usernameVariable: 'KEYCLOAK_ADMIN', passwordVariable: 'KEYCLOAK_ADMIN_PASSWORD')]) {
                    powershell '''
                        $env:JMETER_HOME = Join-Path $env:USERPROFILE 'apache-jmeter-5.6.3'
                        $env:JM_ONE = Join-Path $env:USERPROFILE 'OliveSmart-fixtures/one.png'
                        $env:JM_TWO = Join-Path $env:USERPROFILE 'OliveSmart-fixtures/two.png'
                        ./performance/run.ps1
                    '''
                }
            }
            post {
                always {
                    archiveArtifacts artifacts: "performance/results/build-${env.BUILD_NUMBER}/data.jtl,performance/results/build-${env.BUILD_NUMBER}/html/**", allowEmptyArchive: true
                }
            }
        }
    }

    post {
        success {
            archiveArtifacts artifacts: 'frontend/dist/**'
        }
    }
}
