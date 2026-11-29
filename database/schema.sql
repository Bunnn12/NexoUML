CREATE DATABASE IF NOT EXISTS uml_editor CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER DATABASE uml_editor CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE uml_editor;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  apellido VARCHAR(100) NOT NULL,
  correo VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_modificacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  fecha_eliminacion DATETIME DEFAULT NULL,
  correo_activo VARCHAR(254) GENERATED ALWAYS AS (
    CASE
      WHEN fecha_eliminacion IS NULL THEN correo
      ELSE NULL
    END
  ) STORED,
  UNIQUE KEY uq_usuarios_correo_activo (correo_activo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS diagramas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  contenido_json JSON NOT NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_modificacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  fecha_eliminacion DATETIME DEFAULT NULL,
  CONSTRAINT fk_diagramas_usuarios FOREIGN KEY (usuario_id)
    REFERENCES usuarios (id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  INDEX idx_diagramas_usuario (usuario_id, fecha_eliminacion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Tabla auxiliar creada automáticamente por el servidor para las sesiones.
