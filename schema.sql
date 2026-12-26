
CREATE TABLE IF NOT EXISTS users (
    id       SERIAL PRIMARY KEY,                
    login    VARCHAR(50)  NOT NULL UNIQUE,      
    password VARCHAR(100) NOT NULL,             
    balance  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    is_admin BOOLEAN NOT NULL DEFAULT FALSE
);
