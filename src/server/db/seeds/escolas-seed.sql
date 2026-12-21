-- ==============================================================================
-- CARGA DE DADOS OFICIAL: 30 ESCOLAS ESTADUAIS DA SRE CARANGOLA (SEE-MG)
-- Fonte: Documento Oficial "Contatos Escolas Estaduais da SRE Carangola - 2026"
-- Operação: Upsert (INSERT com ON CONFLICT (codigo_see) DO UPDATE)
-- ==============================================================================

INSERT INTO escolas (id, codigo_see, inep, nome, municipio, director, sre, email)
VALUES
    -- ALTO CAPARAÓ (1 unidade)
    ('esc-96792', '96792', '96792', 'EE Cel. Américo Vespúcio Carvalho', 'Alto Caparaó', 'Monik Gonçalves de Oliveira', 'SRE Carangola', 'escola.96792@educacao.mg.gov.br'),

    -- CAIANA (1 unidade)
    ('esc-96750', '96750', '96750', 'EE Prefeito Jayme Toledo', 'Caiana', 'Iasmin Aguiar Araújo', 'SRE Carangola', 'escola.96750@educacao.mg.gov.br'),

    -- CAPARAÓ (1 unidade)
    ('esc-96784', '96784', '96784', 'EE Professor Francisco Lentz', 'Caparaó', 'Valter Martins da Silva', 'SRE Carangola', 'escola.96784@educacao.mg.gov.br'),

    -- CARANGOLA (8 unidades)
    ('esc-96920', '96920', '96920', 'EE Benedito Valadares', 'Carangola', 'Rosângela Maria de Oliveira', 'SRE Carangola', 'escola.96920@educacao.mg.gov.br'),
    ('esc-96890', '96890', '96890', 'EE Dr. Jonas Faria Castro', 'Carangola', 'Vanusa Silva Cruz', 'SRE Carangola', 'escola.96890@educacao.mg.gov.br'),
    ('esc-97012', '97012', '97012', 'EE Emília Esteves Marques', 'Carangola', 'Maria Célia Marinho Dornelas', 'SRE Carangola', 'escola.97012@educacao.mg.gov.br'),
    ('esc-96938', '96938', '96938', 'EE João Belo de Oliveira', 'Carangola', 'Renato Torres Camilo', 'SRE Carangola', 'escola.96938@educacao.mg.gov.br'),
    ('esc-96971', '96971', '96971', 'EE Melo Viana', 'Carangola', 'Keyla de Oliveira Barcelos', 'SRE Carangola', 'escola.96971@educacao.mg.gov.br'),
    ('esc-97039', '97039', '97039', 'EE Nascimento Leal', 'Carangola', 'Fábio Pereira Nunes', 'SRE Carangola', 'escola.97039@educacao.mg.gov.br'),
    ('esc-97241', '97241', '97241', 'EE Pedro de Oliveira', 'Carangola', 'Bruno de Oliveira Carneiro', 'SRE Carangola', 'escola.97241@educacao.mg.gov.br'),
    ('esc-96806', '96806', '96806', 'EE Walton Batalha Lima', 'Carangola', 'Ana Amélia Rocha Nunes', 'SRE Carangola', 'escola.96806@educacao.mg.gov.br'),

    -- DIVINO (4 unidades)
    ('esc-97551', '97551', '97551', 'EE Dr. Pedro Paulo Neto', 'Divino', 'Renata de Souza Reis Costa', 'SRE Carangola', 'escola.97551@educacao.mg.gov.br'),
    ('esc-97519', '97519', '97519', 'EE Marly de Castro Lima', 'Divino', 'Sandra Aparecida Gomes de Carvalho Bastos', 'SRE Carangola', 'escola.97519@educacao.mg.gov.br'),
    ('esc-97578', '97578', '97578', 'EE Melo Viana', 'Divino', 'Quézia Verônica Rufino Marques', 'SRE Carangola', 'escola.97578@educacao.mg.gov.br'),
    ('esc-97632', '97632', '97632', 'EE Vereador José de Souza Gomes', 'Divino', 'Helton Rodrigues Pereira', 'SRE Carangola', 'escola.97632@educacao.mg.gov.br'),

    -- ESPERA FELIZ (6 unidades)
    ('esc-97683', '97683', '97683', 'EE Altivo Leopoldino de Souza', 'Espera Feliz', 'Adriana Muller Dimas e Souza', 'SRE Carangola', 'escola.97683@educacao.mg.gov.br'),
    ('esc-97675', '97675', '97675', 'EE Erênio de Souza Castro', 'Espera Feliz', 'Cintia Tereza Coelho Costa Verdeiro', 'SRE Carangola', 'escola.97675@educacao.mg.gov.br'),
    ('esc-97764', '97764', '97764', 'EE Fazenda Paraíso', 'Espera Feliz', 'Rosana Gomes Borges', 'SRE Carangola', 'escola.97764@educacao.mg.gov.br'),
    ('esc-97705', '97705', '97705', 'EE Interventor Júlio de Carvalho', 'Espera Feliz', 'Heuda Aparecida Coelho Costa', 'SRE Carangola', 'escola.97705@educacao.mg.gov.br'),
    ('esc-97713', '97713', '97713', 'EE Pedro Inácio Nogueira', 'Espera Feliz', 'Rodolfo Silva Guimarães', 'SRE Carangola', 'escola.97713@educacao.mg.gov.br'),
    ('esc-97721', '97721', '97721', 'EE São Sebastião', 'Espera Feliz', 'Alexandra L. C. dos Santos Moraes', 'SRE Carangola', 'escola.97721@educacao.mg.gov.br'),

    -- FARIA LEMOS (1 unidade)
    ('esc-98035', '98035', '98035', 'EE São Mateus', 'Faria Lemos', 'Juciane Damas Santos', 'SRE Carangola', 'escola.98035@educacao.mg.gov.br'),

    -- FERVEDOURO (4 unidades)
    ('esc-97250', '97250', '97250', 'EE Bom Jesus do Madeira', 'Fervedouro', 'Alexandre Medeiros Muniz', 'SRE Carangola', 'escola.97250@educacao.mg.gov.br'),
    ('esc-97179', '97179', '97179', 'EE Joaquim Bartholomeu Pedrosa', 'Fervedouro', 'Hermes Dias Barbosa', 'SRE Carangola', 'escola.97179@educacao.mg.gov.br'),
    ('esc-351148', '351148', '351148', 'EE Maria Rosa de Freitas', 'Fervedouro', 'Beatriz Aparecida Guimarães dos Santos Andrade', 'SRE Carangola', 'escola.351148@educacao.mg.gov.br'),
    ('esc-97292', '97292', '97292', 'EE São Pedro do Glória', 'Fervedouro', 'Mayra Pereira de Jesus', 'SRE Carangola', 'escola.97292@educacao.mg.gov.br'),

    -- ORIZÂNIA (1 unidade)
    ('esc-97641', '97641', '97641', 'EE Dos Dornelas', 'Orizânia', 'Roanita Henriques Ramos', 'SRE Carangola', 'escola.97641@educacao.mg.gov.br'),

    -- PEDRA DOURADA (1 unidade)
    ('esc-322652', '322652', '322652', 'EE Maria da Conceição Gonçalves Carrara', 'Pedra Dourada', 'Izabella Figueiredo de Almeida e Silva', 'SRE Carangola', 'escola.322652@educacao.mg.gov.br'),

    -- TOMBOS (2 unidades)
    ('esc-99546', '99546', '99546', 'EE Antônia Martins de Barros', 'Tombos', 'Juliana Medeiros Janeti Soares', 'SRE Carangola', 'escola.99546@educacao.mg.gov.br'),
    ('esc-99503', '99503', '99503', 'EE Ilka Campos Vargas', 'Tombos', 'Maisa Gallo Martins Guerra', 'SRE Carangola', 'escola.99503@educacao.mg.gov.br')
ON CONFLICT (codigo_see) DO UPDATE SET
    nome = EXCLUDED.nome,
    municipio = EXCLUDED.municipio,
    director = EXCLUDED.director,
    sre = EXCLUDED.sre,
    email = EXCLUDED.email;
