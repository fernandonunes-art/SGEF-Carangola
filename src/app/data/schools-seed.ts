import { School } from '../models/vacation.model';

/**
 * LISTA OFICIAL DAS 30 UNIDADES ESCOLARES DA SRE CARANGOLA (SEE-MG)
 * Fonte: Documento Oficial "Contatos Escolas Estaduais da SRE Carangola - 2026"
 * 
 * Organizadas por município sede e nome oficial da escola.
 */

export const OFFICIAL_MUNICIPALITIES: string[] = [
  'Alto Caparaó',
  'Caiana',
  'Caparaó',
  'Carangola',
  'Divino',
  'Espera Feliz',
  'Faria Lemos',
  'Fervedouro',
  'Orizânia',
  'Pedra Dourada',
  'Tombos',
];

export const OFFICIAL_SCHOOLS_SEED: School[] = [
  // 1. ALTO CAPARAÓ (1 unidade)
  {
    id: 'esc-96792',
    code: '96792',
    name: 'EE Cel. Américo Vespúcio Carvalho',
    municipality: 'Alto Caparaó',
    director: 'Monik Gonçalves de Oliveira',
    sre: 'SRE Carangola',
    email: 'escola.96792@educacao.mg.gov.br',
  },

  // 2. CAIANA (1 unidade)
  {
    id: 'esc-96750',
    code: '96750',
    name: 'EE Prefeito Jayme Toledo',
    municipality: 'Caiana',
    director: 'Iasmin Aguiar Araújo',
    sre: 'SRE Carangola',
    email: 'escola.96750@educacao.mg.gov.br',
  },

  // 3. CAPARAÓ (1 unidade)
  {
    id: 'esc-96784',
    code: '96784',
    name: 'EE Professor Francisco Lentz',
    municipality: 'Caparaó',
    director: 'Valter Martins da Silva',
    sre: 'SRE Carangola',
    email: 'escola.96784@educacao.mg.gov.br',
  },

  // 4. CARANGOLA (8 unidades)
  {
    id: 'esc-96920',
    code: '96920',
    name: 'EE Benedito Valadares',
    municipality: 'Carangola',
    director: 'Rosângela Maria de Oliveira',
    sre: 'SRE Carangola',
    email: 'escola.96920@educacao.mg.gov.br',
  },
  {
    id: 'esc-96890',
    code: '96890',
    name: 'EE Dr. Jonas Faria Castro',
    municipality: 'Carangola',
    director: 'Vanusa Silva Cruz',
    sre: 'SRE Carangola',
    email: 'escola.96890@educacao.mg.gov.br',
  },
  {
    id: 'esc-97012',
    code: '97012',
    name: 'EE Emília Esteves Marques',
    municipality: 'Carangola',
    director: 'Maria Célia Marinho Dornelas',
    sre: 'SRE Carangola',
    email: 'escola.97012@educacao.mg.gov.br',
  },
  {
    id: 'esc-96938',
    code: '96938',
    name: 'EE João Belo de Oliveira',
    municipality: 'Carangola',
    director: 'Renato Torres Camilo',
    sre: 'SRE Carangola',
    email: 'escola.96938@educacao.mg.gov.br',
  },
  {
    id: 'esc-96971',
    code: '96971',
    name: 'EE Melo Viana',
    municipality: 'Carangola',
    director: 'Keyla de Oliveira Barcelos',
    sre: 'SRE Carangola',
    email: 'escola.96971@educacao.mg.gov.br',
  },
  {
    id: 'esc-97039',
    code: '97039',
    name: 'EE Nascimento Leal',
    municipality: 'Carangola',
    director: 'Fábio Pereira Nunes',
    sre: 'SRE Carangola',
    email: 'escola.97039@educacao.mg.gov.br',
  },
  {
    id: 'esc-97241',
    code: '97241',
    name: 'EE Pedro de Oliveira',
    municipality: 'Carangola',
    director: 'Bruno de Oliveira Carneiro',
    sre: 'SRE Carangola',
    email: 'escola.97241@educacao.mg.gov.br',
  },
  {
    id: 'esc-96806',
    code: '96806',
    name: 'EE Walton Batalha Lima',
    municipality: 'Carangola',
    director: 'Ana Amélia Rocha Nunes',
    sre: 'SRE Carangola',
    email: 'escola.96806@educacao.mg.gov.br',
  },

  // 5. DIVINO (4 unidades)
  {
    id: 'esc-97551',
    code: '97551',
    name: 'EE Dr. Pedro Paulo Neto',
    municipality: 'Divino',
    director: 'Renata de Souza Reis Costa',
    sre: 'SRE Carangola',
    email: 'escola.97551@educacao.mg.gov.br',
  },
  {
    id: 'esc-97519',
    code: '97519',
    name: 'EE Marly de Castro Lima',
    municipality: 'Divino',
    director: 'Sandra Aparecida Gomes de Carvalho Bastos',
    sre: 'SRE Carangola',
    email: 'escola.97519@educacao.mg.gov.br',
  },
  {
    id: 'esc-97578',
    code: '97578',
    name: 'EE Melo Viana',
    municipality: 'Divino',
    director: 'Quézia Verônica Rufino Marques',
    sre: 'SRE Carangola',
    email: 'escola.97578@educacao.mg.gov.br',
  },
  {
    id: 'esc-97632',
    code: '97632',
    name: 'EE Vereador José de Souza Gomes',
    municipality: 'Divino',
    director: 'Helton Rodrigues Pereira',
    sre: 'SRE Carangola',
    email: 'escola.97632@educacao.mg.gov.br',
  },

  // 6. ESPERA FELIZ (6 unidades)
  {
    id: 'esc-97683',
    code: '97683',
    name: 'EE Altivo Leopoldino de Souza',
    municipality: 'Espera Feliz',
    director: 'Adriana Muller Dimas e Souza',
    sre: 'SRE Carangola',
    email: 'escola.97683@educacao.mg.gov.br',
  },
  {
    id: 'esc-97675',
    code: '97675',
    name: 'EE Erênio de Souza Castro',
    municipality: 'Espera Feliz',
    director: 'Cintia Tereza Coelho Costa Verdeiro',
    sre: 'SRE Carangola',
    email: 'escola.97675@educacao.mg.gov.br',
  },
  {
    id: 'esc-97764',
    code: '97764',
    name: 'EE Fazenda Paraíso',
    municipality: 'Espera Feliz',
    director: 'Rosana Gomes Borges',
    sre: 'SRE Carangola',
    email: 'escola.97764@educacao.mg.gov.br',
  },
  {
    id: 'esc-97705',
    code: '97705',
    name: 'EE Interventor Júlio de Carvalho',
    municipality: 'Espera Feliz',
    director: 'Heuda Aparecida Coelho Costa',
    sre: 'SRE Carangola',
    email: 'escola.97705@educacao.mg.gov.br',
  },
  {
    id: 'esc-97713',
    code: '97713',
    name: 'EE Pedro Inácio Nogueira',
    municipality: 'Espera Feliz',
    director: 'Rodolfo Silva Guimarães',
    sre: 'SRE Carangola',
    email: 'escola.97713@educacao.mg.gov.br',
  },
  {
    id: 'esc-97721',
    code: '97721',
    name: 'EE São Sebastião',
    municipality: 'Espera Feliz',
    director: 'Alexandra L. C. dos Santos Moraes',
    sre: 'SRE Carangola',
    email: 'escola.97721@educacao.mg.gov.br',
  },

  // 7. FARIA LEMOS (1 unidade)
  {
    id: 'esc-98035',
    code: '98035',
    name: 'EE São Mateus',
    municipality: 'Faria Lemos',
    director: 'Juciane Damas Santos',
    sre: 'SRE Carangola',
    email: 'escola.98035@educacao.mg.gov.br',
  },

  // 8. FERVEDOURO (4 unidades)
  {
    id: 'esc-97250',
    code: '97250',
    name: 'EE Bom Jesus do Madeira',
    municipality: 'Fervedouro',
    director: 'Alexandre Medeiros Muniz',
    sre: 'SRE Carangola',
    email: 'escola.97250@educacao.mg.gov.br',
  },
  {
    id: 'esc-97179',
    code: '97179',
    name: 'EE Joaquim Bartholomeu Pedrosa',
    municipality: 'Fervedouro',
    director: 'Hermes Dias Barbosa',
    sre: 'SRE Carangola',
    email: 'escola.97179@educacao.mg.gov.br',
  },
  {
    id: 'esc-351148',
    code: '351148',
    name: 'EE Maria Rosa de Freitas',
    municipality: 'Fervedouro',
    director: 'Beatriz Aparecida Guimarães dos Santos Andrade',
    sre: 'SRE Carangola',
    email: 'escola.351148@educacao.mg.gov.br',
  },
  {
    id: 'esc-97292',
    code: '97292',
    name: 'EE São Pedro do Glória',
    municipality: 'Fervedouro',
    director: 'Mayra Pereira de Jesus',
    sre: 'SRE Carangola',
    email: 'escola.97292@educacao.mg.gov.br',
  },

  // 9. ORIZÂNIA (1 unidade)
  {
    id: 'esc-97641',
    code: '97641',
    name: 'EE Dos Dornelas',
    municipality: 'Orizânia',
    director: 'Roanita Henriques Ramos',
    sre: 'SRE Carangola',
    email: 'escola.97641@educacao.mg.gov.br',
  },

  // 10. PEDRA DOURADA (1 unidade)
  {
    id: 'esc-322652',
    code: '322652',
    name: 'EE Maria da Conceição Gonçalves Carrara',
    municipality: 'Pedra Dourada',
    director: 'Izabella Figueiredo de Almeida e Silva',
    sre: 'SRE Carangola',
    email: 'escola.322652@educacao.mg.gov.br',
  },

  // 11. TOMBOS (2 unidades)
  {
    id: 'esc-99546',
    code: '99546',
    name: 'EE Antônia Martins de Barros',
    municipality: 'Tombos',
    director: 'Juliana Medeiros Janeti Soares',
    sre: 'SRE Carangola',
    email: 'escola.99546@educacao.mg.gov.br',
  },
  {
    id: 'esc-99503',
    code: '99503',
    name: 'EE Ilka Campos Vargas',
    municipality: 'Tombos',
    director: 'Maisa Gallo Martins Guerra',
    sre: 'SRE Carangola',
    email: 'escola.99503@educacao.mg.gov.br',
  },
];

/**
 * Função utilitária para buscar escola por código SEE/INEP ou ID
 */
export function findSchoolByCodeOrId(codeOrId: string): School | undefined {
  return OFFICIAL_SCHOOLS_SEED.find((s) => s.code === codeOrId || s.id === codeOrId);
}
