-- NexoUML 1.2.0 | MySQL 8.x | Ejecutar en Workbench con respaldo previo.
-- Conserva todos los registros, IDs y relaciones. No borra tablas.
USE uml_editor;
-- Detectar el índice UNIQUE anterior sobre correo (en el esquema original: correo).
SET @indice_anterior = (
  SELECT INDEX_NAME
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND NON_UNIQUE = 0
  GROUP BY INDEX_NAME
  HAVING COUNT(*) = 1
    AND MAX(COLUMN_NAME) = 'correo'
  LIMIT 1
);
SET @ya_migrado = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'correo_activo'
);
-- Si ya se ejecutó, no repite el cambio. El ALTER es una sola operación.
SET @sql = IF(@ya_migrado>0,
 'SELECT ''La columna correo_activo ya existe; verifica el índice al final.'' AS resultado',
 CONCAT('ALTER TABLE usuarios ', IF(@indice_anterior IS NULL,'',CONCAT('DROP INDEX `',REPLACE(@indice_anterior,'`','``'),'`, ')),
 'ADD COLUMN correo_activo VARCHAR(254) GENERATED ALWAYS AS (CASE WHEN fecha_eliminacion IS NULL THEN correo ELSE NULL END) STORED, ADD UNIQUE KEY uq_usuarios_correo_activo (correo_activo)'));
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;
SHOW INDEX FROM usuarios;
SELECT id,correo,fecha_eliminacion,correo_activo FROM usuarios ORDER BY id;
