CREATE TABLE IF NOT EXISTS avisos_ausencia (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  odontologo_id   INT NOT NULL,
  fecha_inicio    DATE NOT NULL,
  fecha_fin       DATE,
  motivo          VARCHAR(160) NOT NULL,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_avisos_ausencia_fecha (fecha_inicio, creado_en),
  FOREIGN KEY (odontologo_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cambios_sistema (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  recursos        VARCHAR(255) NOT NULL,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cambios_sistema_creado (creado_en)
) ENGINE=InnoDB;
