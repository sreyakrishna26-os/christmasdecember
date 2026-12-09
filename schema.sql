-- Optional: the site creates this table automatically on first load.
CREATE DATABASE IF NOT EXISTS winter_whispers CHARACTER SET utf8mb4;
USE winter_whispers;
CREATE TABLE IF NOT EXISTS documents (
  collection VARCHAR(32) NOT NULL,
  doc_id VARCHAR(64) NOT NULL,
  data LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (collection, doc_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
