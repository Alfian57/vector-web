CREATE ROLE vector_web_jury LOGIN PASSWORD 'vector_release_db_test_password';
CREATE ROLE vector_app LOGIN PASSWORD 'vector_app_test_password';

CREATE DATABASE vector_web_jury OWNER vector_web_jury;
CREATE DATABASE vektor_test OWNER vector_app;
CREATE DATABASE vector_web_jury_restore OWNER vector_web_jury;

ALTER ROLE vector_web_jury SUPERUSER;
ALTER ROLE vector_app SUPERUSER;
