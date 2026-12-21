import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../services/auth';
import { VacationService } from '../../services/vacation';

export type ManualProfile = 'ESCOLA_DIRECAO' | 'DIPE_ADMIN';

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  profile: ManualProfile | 'ALL';
  legalRef?: string;
  keywords: string[];
}

export interface LegalNorm {
  id: string;
  name: string;
  category: string;
  summary: string;
  articles: string;
  relevance: string;
}

@Component({
  selector: 'app-manuals-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './manuals-view.html',
})
export class ManualsView {
  readonly authService: AuthService | null = null;
  readonly vacationService: VacationService | null = null;

  // Perfil selecionado no manual (inicia com o perfil da sessão ou 'ESCOLA_DIRECAO')
  readonly selectedProfile = signal<ManualProfile>('ESCOLA_DIRECAO');

  constructor() {
    try {
      this.authService = inject(AuthService);
      if (this.authService?.isDipeAdmin()) {
        this.selectedProfile.set('DIPE_ADMIN');
      }
    } catch {
      // Modo teste / ambiente sem injection context
    }

    try {
      this.vacationService = inject(VacationService);
    } catch {
      // Modo teste / ambiente sem injection context
    }
  }

  // Termo de busca textual reativo
  readonly searchQuery = signal<string>('');

  // Estado dos acordeões de FAQ (conjunto de IDs abertos)
  readonly openedFaqs = signal<Set<string>>(new Set(['faq-1', 'faq-2']));

  // Modal de detalhe legal
  readonly selectedNormForModal = signal<LegalNorm | null>(null);

  // Lista de tags de busca rápida
  readonly quickTags: { label: string; query: string }[] = [
    { label: 'Carência de 11 Meses', query: 'carência' },
    { label: 'Fracionamento 15/10', query: 'fracionamento' },
    { label: 'Impressão A4', query: 'impressão' },
    { label: 'Parto Prematuro', query: 'parto' },
    { label: 'Acúmulo Excepcional', query: 'acúmulo' },
    { label: 'Integração SISAP', query: 'SISAP' },
    { label: 'Google Calendar', query: 'calendar' },
    { label: 'Homologação SHA-256', query: 'homologação' },
  ];

  // Base de Perguntas Frequentes (FAQ)
  readonly faqs: FaqItem[] = [
    {
      id: 'faq-1',
      question: 'Como funciona a trava de carência de 11 meses para servidores contratados?',
      answer: 'O Memorando-Circular nº 20/2023/SEE/ALNP e a Lei Estadual nº 869/1952 exigem 11 meses de efetivo exercício no cargo para a fruição de férias regulamentares. Para servidores convocados/designados (Lei Estadual nº 23.750/2020), se houver dispensa em 31/12 e nova admissão em 02/01, ocorre quebra formal de vínculo (lapso de 1 dia), reiniciando a contagem de carência. O SGEF emite alerta preventivo caso a data inicial das férias ocorra antes de 11 meses contados da última admissão.',
      profile: 'ESCOLA_DIRECAO',
      legalRef: 'Memorando-Circular nº 20/2023/SEE/ALNP & Lei nº 23.750/2020',
      keywords: ['carência', 'contratado', 'designado', 'quebra de vínculo', '11 meses', 'admissão'],
    },
    {
      id: 'faq-2',
      question: 'Quais são as combinações de fracionamento legalmente permitidas?',
      answer: 'Para o Quadro Administrativo das escolas da SRE Carangola, a cota anual é de 25 dias úteis, podendo ser usufruída de forma integral (25 dias) ou dividida em até 2 períodos (15+10 dias, 10+15 dias ou 12+13 dias). É proibido fracionar em 3 ou mais períodos e nenhuma fração pode ser inferior ao piso regulamentar de 10 dias úteis.',
      profile: 'ESCOLA_DIRECAO',
      legalRef: 'Item 2 do Memorando-Circular nº 20/2023/SEE/ALNP',
      keywords: ['fracionamento', '15 dias', '10 dias', '2 períodos', 'piso', 'dias úteis'],
    },
    {
      id: 'faq-3',
      question: 'O servidor adoeceu durante o gozo de férias. Ele pode suspender a escala?',
      answer: 'NÃO. Nos termos expressos do Item 3.1 da Orientação de Serviço SEPLAG/SCAP nº 10/2014, o adoecimento do servidor durante o gozo de férias regulamentares NÃO interrompe nem suspende a fruição. A licença médica requerida somente começará a produzir efeitos a contar do primeiro dia útil subsequente ao término regular da fração agendada.',
      profile: 'ALL',
      legalRef: 'OS SEPLAG/SCAP nº 10/2014 (Item 3.1)',
      keywords: ['licença médica', 'lts', 'adoecimento', 'interrupção', 'vedação', 'atestado'],
    },
    {
      id: 'faq-4',
      question: 'O que ocorre se a servidora tiver parto prematuro durante as férias?',
      answer: 'O parto prematuro constitui exceção legal expressa. Conforme a Lei Estadual nº 869/1952 e Decreto nº 44.693/2007, as férias são imediatamente suspensas a contar da data do parto. Inicia-se a licença-maternidade de 180 dias e o saldo residual de dias úteis remanescentes é automaticamente reprogramado pelo sistema para fruição logo após a alta da licença.',
      profile: 'ALL',
      legalRef: 'Lei Estadual nº 869/1952 & Decreto nº 44.693/2007',
      keywords: ['parto prematuro', 'maternidade', '180 dias', 'suspensão', 'saldo residual'],
    },
    {
      id: 'faq-5',
      question: 'Como a DIPE realiza a homologação com Carimbo Eletrônico SHA-256?',
      answer: 'A homologação pela Direção Escolar e conferência regional pela DIPE fecha a folha de férias com o cálculo do Carimbo Eletrônico SHA-256. O carimbo sintetiza os MASPs dos servidores, cargos, frações e datas validadas. Qualquer alteração posterior em rascunhos requer protocolo extemporâneo ad-hoc isolado, impedindo corrupção do lote homologado.',
      profile: 'DIPE_ADMIN',
      legalRef: 'Resolução SEE/MG & Portaria DIPE/SRE Carangola',
      keywords: ['homologação', 'sha-256', 'carimbo eletrônico', 'dipe', 'conferência', 'lote'],
    },
    {
      id: 'faq-6',
      question: 'Como os dados homologados no SGEF são transferidos para o SISAP?',
      answer: 'A DIPE utiliza a exportação consolidada do SGEF contendo colunas padronizadas no layout da SEPLAG: MASP, Código da Escola (Censo/INEP), Fração (1ª ou 2ª), Data Início, Data Fim, Dias Úteis e Ano Fiscal. Esses registros são validados e integrados no módulo de férias da folha de pagamento do SISAP.',
      profile: 'DIPE_ADMIN',
      legalRef: 'Manual de Procedimentos SISAP / SEPLAG-MG',
      keywords: ['sisap', 'seplag', 'folha de pagamento', 'integração', 'exportação', 'digitação'],
    },
    {
      id: 'faq-7',
      question: 'Como emitir o Relatório Oficial Timbrado sem desconfigurar na impressão A4?',
      answer: 'O SGEF possui folha de estilos dedicada (@media print). Basta acessar a aba "Relatório Oficial (PDF)", clicar no botão "Imprimir / Salvar em PDF" e selecionar tamanho de papel A4 com margens normais. O sistema oculta automaticamente cabeçalhos e botões da aplicação, gerando o cabeçalho timbrado oficial do Estado de Minas Gerais.',
      profile: 'ESCOLA_DIRECAO',
      legalRef: 'Padrão Gráfico Institucional SEE/MG',
      keywords: ['impressão a4', 'relatório oficial', 'timbrado', 'pdf', 'margens', 'download'],
    },
    {
      id: 'faq-8',
      question: 'O saldo de férias acumulado por licença que transpôs o ano reduz a cota do novo exercício?',
      answer: 'NÃO. Aplica-se a estrita Regra de Não-Interferência. O saldo transportado por motivo de licença que atravessou 31 de dezembro (Art. 154 da Lei 869/1952) permanece em protocolo isolado de acúmulo excepcional. O servidor mantém intacto o direito aos 25 dias úteis devidos no ano corrente, podendo fracioná-los normalmente.',
      profile: 'ALL',
      legalRef: 'Art. 154 da Lei nº 869/1952 & Mem.-Circ. nº 20/2023/SEE/ALNP',
      keywords: ['não-interferência', 'acúmulo excepcional', 'transposição', '31/12', 'saldo'],
    },
    {
      id: 'faq-9',
      question: 'Por que os professores (PEB) e especialistas (EEB) não constam nesta escala de férias?',
      answer: 'O SGEF é projetado e parametrizado com exclusividade para o Quadro Administrativo das escolas e da SRE (ATB, ASB, Secretários e carreiras técnicas). Os servidores do Quadro do Magistério (Professores e Especialistas) usufruem férias e recessos escolares coletivos de acordo com o Calendário Escolar anual da SEE/MG, não se sujeitando ao regime de escala individual contínua de 25 dias úteis regulado pelo Memorando-Circular nº 20/2023/SEE/ALNP.',
      profile: 'ALL',
      legalRef: 'Lei Estadual nº 7.109/1977 (Estatuto do Magistério) e Resolução do Calendário Escolar SEE/MG',
      keywords: ['magistério', 'professor', 'docente', 'especialista', 'peb', 'eeb', 'calendário escolar', 'férias coletivas', 'quadro administrativo'],
    },
  ];

  // Quadro de Embasamento Legal
  readonly legalNorms: LegalNorm[] = [
    {
      id: 'norm-1',
      name: 'Memorando-Circular nº 20/2023/SEE/ALNP',
      category: 'Regulamentação Específica SEE/MG',
      summary: 'Estabelece diretrizes operacionais para a elaboração e cumprimento da escala de férias do Quadro Administrativo das escolas estaduais.',
      articles: 'Fixa 25 dias úteis de férias; fracionamento em até 2 períodos (piso de 10 dias úteis); cumprimento estrito do interstício de 11 meses de carência de efetivo exercício.',
      relevance: 'Base normativa central aplicada pelo motor de regras do SGEF.',
    },
    {
      id: 'norm-2',
      name: 'Lei Estadual nº 869/1952 (Arts. 152 a 158)',
      category: 'Estatuto dos Funcionários Civis de MG',
      summary: 'Estatuto geral dos servidores públicos civis do Estado de Minas Gerais, disciplinando o direito constitucional a férias e acúmulos.',
      articles: 'Art. 152 (Direito a férias anuais); Art. 154 (Exceção de acúmulo por necessidade imperiosa de serviço ou licença legal); Art. 156 (Proibição de acumulação ordinária).',
      relevance: 'Fundamenta as travas de limite fiscal de 31/12 e a exceção de transporte de saldo.',
    },
    {
      id: 'norm-3',
      name: 'Orientação de Serviço SEPLAG/SCAP nº 10/2014',
      category: 'Diretriz de Pessoal SEPLAG/MG',
      summary: 'Uniformiza a gestão de afastamentos por saúde e sua relação direta com as férias regulamentares dos servidores estaduais.',
      articles: 'Item 3.1: Veda terminantemente a suspensão ou interrupção de férias em curso por motivo de adoecimento (LTS). A licença médica só vige após o término das férias.',
      relevance: 'Fundamenta o bloqueio legal inviolável do sistema contra interrupções por atestado.',
    },
    {
      id: 'norm-4',
      name: 'Lei Estadual nº 23.750/2020',
      category: 'Contratação Temporária SEE/MG',
      summary: 'Regulamenta o regime de convocação e designação temporária nas escolas estaduais para suprir demandas pedagógicas e administrativas.',
      articles: 'Art. 8º a 12: Define a natureza do vínculo temporário e os efeitos da dispensa anual em 31/12 sobre a contagem de tempo de serviço e carência de benefícios.',
      relevance: 'Exige a validação do lapso funcional entre contratos para evitar concessão indevida.',
    },
    {
      id: 'norm-5',
      name: 'Decreto Estadual nº 44.693/2007',
      category: 'Decreto do Executivo Estadual',
      summary: 'Regulamenta o pagamento da remuneração das férias regulamentares e a quitação do terço constitucional no serviço público estadual.',
      articles: 'Art. 3º: Determina a quitação integral do terço constitucional preferencialmente no primeiro período de gozo em caso de opção por fracionamento.',
      relevance: 'Incluído como cláusula obrigatória no Termo de Opção de Fracionamento do SGEF.',
    },
  ];

  // Filtro reativo de FAQs com base na busca e perfil
  readonly filteredFaqs = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const profile = this.selectedProfile();

    return this.faqs.filter((faq) => {
      const matchProfile = faq.profile === 'ALL' || faq.profile === profile;
      if (!matchProfile) return false;

      if (!query) return true;

      const inQuestion = faq.question.toLowerCase().includes(query);
      const inAnswer = faq.answer.toLowerCase().includes(query);
      const inLegal = faq.legalRef?.toLowerCase().includes(query) ?? false;
      const inKeywords = faq.keywords.some((k) => k.toLowerCase().includes(query));

      return inQuestion || inAnswer || inLegal || inKeywords;
    });
  });

  // Métodos de Ação
  setProfile(profile: ManualProfile): void {
    this.selectedProfile.set(profile);
  }

  setSearch(query: string): void {
    this.searchQuery.set(query);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  toggleFaq(id: string): void {
    this.openedFaqs.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  isFaqOpen(id: string): boolean {
    return this.openedFaqs().has(id);
  }

  openNormModal(norm: LegalNorm): void {
    this.selectedNormForModal.set(norm);
  }

  closeNormModal(): void {
    this.selectedNormForModal.set(null);
  }

  printManual(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}

export { ManualsView as ManualsViewComponent };

