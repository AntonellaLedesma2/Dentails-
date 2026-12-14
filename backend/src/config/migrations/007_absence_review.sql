ALTER TABLE avisos_ausencia
  ADD COLUMN estado ENUM('revision', 'aprobada', 'rechazada') NOT NULL DEFAULT 'revision',
  ADD COLUMN respuesta VARCHAR(500) NULL;
