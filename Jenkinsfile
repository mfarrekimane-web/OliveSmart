pipeline {
    agent any

    tools {
        nodejs 'Node 24'
    }

    options {
        skipDefaultCheckout()
    }

    parameters {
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
                        sh 'mvn -B -ntp -f detection/pom.xml test'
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
                            sh """
                                python3 -m venv .venv
                                .venv/bin/python -m pip install --disable-pip-version-check 'Pillow>=10'
                                .venv/bin/python -m unittest discover -s tests -v
                            """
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
                        sh 'bash ci/test-varietes-auth.sh'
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
            steps {
                script {
                    def scannerHome = tool 'SonarScanner'
                    withSonarQubeEnv('OliveSmart SonarQube') {
                        sh "${scannerHome}/bin/sonar-scanner"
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
    }

    post {
        success {
            archiveArtifacts artifacts: 'frontend/dist/**'
        }
    }
}
