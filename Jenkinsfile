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

        stage('Tester le comptage') {
            steps {
                sh 'bash ci/test-comptage.sh'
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
    }

    post {
        success {
            archiveArtifacts artifacts: 'frontend/dist/**'
        }
    }
}
