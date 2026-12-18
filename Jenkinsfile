pipeline {
    agent any

    tools {
        nodejs 'Node 24'
    }

    options {
        skipDefaultCheckout()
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
    }

    post {
        success {
            archiveArtifacts artifacts: 'frontend/dist/**'
        }
    }
}
