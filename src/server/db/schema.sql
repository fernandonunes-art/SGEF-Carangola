-- ==============================================================================
-- ESQUEMA RELACIONAL CENTRALIZADO SGEF (SRE CARANGOLA / SEE-MG)
-- ==============================================================================

-- 1. TABELA DE ESCOLAS (escolas)
CREATE TABLE IF NOT EXISTS escolas (
    id VARCHAR(64) PRIMARY KEY,
    codigo_see VARCHAR(32) NOT NULL UNIQUE,
    inep VARCHAR(32),
    nome VARCHAR(255) NOT NULL,
    municipio VARCHAR(100) NOT NULL,
    sre VARCHAR(128) NOT NULL DEFAULT 'SRE Carangola',
    director VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABELA DE USUÁRIOS DO SISTEMA (usuarios)
-- E-mails pré-cadastrados autorizados a acessar via Google OAuth (Supabase Auth) ou senha institucional
CREATE TABLE IF NOT EXISTS usuarios (
    id VARCHAR(64) PRIMARY KEY,
    nome VARCHAR(255),
    email VARCHAR(255) NOT NULL UNIQUE,
    masp VARCHAR(32),
    perfil VARCHAR(32) NOT NULL CHECK (
        perfil IN ('ESCOLA', 'ESCOLA_DIRECAO', 'TAXADOR', 'DIPE_ADMIN', 'ADMIN', 'ADMIN_TI')
    ),
    escola_id VARCHAR(64),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usuario_escola 
        FOREIGN KEY (escola_id) 
        REFERENCES escolas(id) 
        ON DELETE SET NULL 
        ON UPDATE CASCADE
);

-- Migração segura para bancos já criados anteriormente
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS nome VARCHAR(255);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS masp VARCHAR(32);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. TABELA DE SERVIDORES (servidores)
CREATE TABLE IF NOT EXISTS servidores (
    id VARCHAR(64) PRIMARY KEY,
    masp VARCHAR(32) NOT NULL,
    nome VARCHAR(255) NOT NULL,
    adm INTEGER NOT NULL DEFAULT 1,
    cargo VARCHAR(120) NOT NULL,
    cargo_formal VARCHAR(64) NOT NULL,
    role_category VARCHAR(64) NOT NULL DEFAULT 'Administrativo',
    department VARCHAR(120) NOT NULL DEFAULT 'Secretaria Escolar',
    vinculo VARCHAR(32) NOT NULL CHECK (vinculo IN ('EFETIVO', 'CONTRATADO')),
    data_admissao DATE NOT NULL,
    escola_id VARCHAR(64) NOT NULL,
    ano_exercicio INTEGER NOT NULL DEFAULT 2027,
    source_servidor_id VARCHAR(64),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(32),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_servidor_masp_escola_ano UNIQUE (masp, escola_id, ano_exercicio),
    CONSTRAINT fk_servidor_escola 
        FOREIGN KEY (escola_id) 
        REFERENCES escolas(id) 
        ON DELETE RESTRICT 
        ON UPDATE CASCADE
);

-- 4. TABELA DE ESCALAS DE FÉRIAS (escalas_ferias)
CREATE TABLE IF NOT EXISTS escalas_ferias (
    id VARCHAR(64) PRIMARY KEY,
    servidor_id VARCHAR(64) NOT NULL,
    escola_id VARCHAR(64) NOT NULL,
    ano_exercicio INTEGER NOT NULL,
    fracionamento VARCHAR(32) NOT NULL CHECK (
        fracionamento IN ('integral_25', 'fracionado_10_15', 'fracionado_15_10', 'fracionado_12_13')
    ),
    dias_uteis_total INTEGER NOT NULL DEFAULT 25,
    data_inicio_1 DATE,
    data_fim_1 DATE,
    dias_uteis_1 INTEGER,
    data_inicio_2 DATE,
    data_fim_2 DATE,
    dias_uteis_2 INTEGER,
    data_retorno DATE,
    status VARCHAR(40) NOT NULL CHECK (
        status IN ('RASCUNHO', 'ENVIADO', 'HOMOLOGADO', 'Em Gozo', 'Concluído', 'Cancelado', 'Interrompido por Licença')
    ) DEFAULT 'RASCUNHO',
    acumulo_excepcional_motivo VARCHAR(64),
    acumulo_excepcional_saldo INTEGER,
    audit_hash VARCHAR(128),
    director_signature TEXT,
    created_by_user_id VARCHAR(64),
    version INTEGER NOT NULL DEFAULT 1, -- Controle de concorrência otimista
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_escala_servidor 
        FOREIGN KEY (servidor_id) 
        REFERENCES servidores(id) 
        ON DELETE RESTRICT 
        ON UPDATE CASCADE,
    CONSTRAINT fk_escala_escola 
        FOREIGN KEY (escola_id) 
        REFERENCES escolas(id) 
        ON DELETE RESTRICT 
        ON UPDATE CASCADE
);

-- 5. TABELA DE AUDITORIA DE HOMOLOGAÇÃO (homologacao_audits)
CREATE TABLE IF NOT EXISTS homologacao_audits (
    id VARCHAR(64) PRIMARY KEY,
    escola_id VARCHAR(64) NOT NULL,
    ano_exercicio INTEGER NOT NULL,
    director_name VARCHAR(255) NOT NULL,
    director_masp VARCHAR(32) NOT NULL,
    audit_hash VARCHAR(128) NOT NULL UNIQUE,
    schedules_count INTEGER NOT NULL,
    homologated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_escola 
        FOREIGN KEY (escola_id) 
        REFERENCES escolas(id) 
        ON DELETE RESTRICT 
        ON UPDATE CASCADE
);

-- ==============================================================================
-- ÍNDICES DE PERFORMANCE E BUSCA FREQUENTE
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_servidores_masp ON servidores(masp);
CREATE INDEX IF NOT EXISTS idx_servidores_escola ON servidores(escola_id);
CREATE INDEX IF NOT EXISTS idx_servidores_escola_ano ON servidores(escola_id, ano_exercicio);
CREATE INDEX IF NOT EXISTS idx_escalas_escola ON escalas_ferias(escola_id);
CREATE INDEX IF NOT EXISTS idx_escalas_servidor ON escalas_ferias(servidor_id);
CREATE INDEX IF NOT EXISTS idx_escalas_ano ON escalas_ferias(ano_exercicio);
CREATE INDEX IF NOT EXISTS idx_escalas_escola_ano ON escalas_ferias(escola_id, ano_exercicio);
CREATE INDEX IF NOT EXISTS idx_escolas_municipio ON escolas(municipio);
