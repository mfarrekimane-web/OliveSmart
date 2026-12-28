pipeline {
    agent any

    tools {
        nodejs 'Node 24'
    }

    options {
        skipDefaultCheckout()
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
                checkout scm
            }
        }

        stage('Installer les dependances React') {
            steps {
                dir('frontend') {
                    sh 'node --version'
                    sh 'npm ci --no-audit --no-fund'
                }
            }
        }

        stage('Compiler React') {
            steps {
                dir('frontend') {
                    sh 'npm run build'
                }
            }
        }

        stage('Tests en parallele') {
            parallel {
                stage('Tester le comptage') {
                    steps {
                        sh 'bash ci/test-comptage.sh'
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
                        sh 'bash ci/test-carte-segmentation.sh'
                    }
                }

                stage('Tester l\'authentification et les varietes') {
                    steps {
                        script {
                            if (isUnix()) {
                                sh 'bash ci/test-varietes-auth.sh'
                            } else {
                                sh 'unset JAVA_HOME; bash ci/test-varietes-auth.sh'
                            }
                        }
                    }
                }

                stage('Verifier la configuration SonarQube') {
                    steps {
                        sh 'node --test ci/test-jenkins-sonar.test.mjs'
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
                        def coverage = "mvn -B -ntp -f ${module}/pom.xml org.jacoco:jacoco-maven-plugin:0.8.13:prepare-agent test org.jacoco:jacoco-maven-plugin:0.8.13:report"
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
