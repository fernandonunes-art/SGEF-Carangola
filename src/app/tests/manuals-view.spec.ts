import '@angular/compiler';
import { describe, it, expect, beforeEach } from 'vitest';
import { ManualsView } from '../components/manuals-view/manuals-view';
import { dbStore } from '../../server/db/store';
import { seedLegalFrontierData } from '../../server/db/seeds/legal-frontier-seed';

describe('SGEF — ManualsViewComponent (Aba de Manuais de Uso)', () => {
  beforeEach(() => {
    seedLegalFrontierData(dbStore);
  });

  it('deve inicializar com o perfil padrão e listas de FAQs e normas legais carregadas', () => {
    const component = new ManualsView();

    expect(component).toBeDefined();
    expect(component.selectedProfile()).toBeDefined();
    expect(component.faqs.length).toBeGreaterThanOrEqual(8);
    expect(component.legalNorms.length).toBeGreaterThanOrEqual(5);
    expect(component.quickTags.length).toBeGreaterThanOrEqual(6);
  });

  it('deve alternar dinamicamente entre Guia da Escola e Guia da DIPE via Signal', () => {
    const component = new ManualsView();

    component.setProfile('ESCOLA_DIRECAO');
    expect(component.selectedProfile()).toBe('ESCOLA_DIRECAO');

    component.setProfile('DIPE_ADMIN');
    expect(component.selectedProfile()).toBe('DIPE_ADMIN');
  });

  it('deve filtrar reativamente as Perguntas Frequentes (FAQ) com base no termo de busca', () => {
    const component = new ManualsView();
    component.setProfile('ESCOLA_DIRECAO');

    // Busca pela palavra-chave 'carência'
    component.setSearch('carência');
    expect(component.searchQuery()).toBe('carência');

    const filtered = component.filteredFaqs();
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((f) => 
      f.question.toLowerCase().includes('carência') || 
      f.answer.toLowerCase().includes('carência') ||
      f.keywords.includes('carência')
    )).toBe(true);

    // Limpa a busca
    component.clearSearch();
    expect(component.searchQuery()).toBe('');
    expect(component.filteredFaqs().length).toBeGreaterThan(filtered.length);
  });

  it('deve filtrar FAQs do Administrador Central quando o termo pesquisado for "SISAP"', () => {
    const component = new ManualsView();
    component.setProfile('DIPE_ADMIN');

    component.setSearch('SISAP');
    const filtered = component.filteredFaqs();
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.some((f) => f.keywords.includes('sisap'))).toBe(true);
  });

  it('deve controlar a abertura e fechamento de acordions (FAQ toggle)', () => {
    const component = new ManualsView();
    const testId = 'faq-custom-test';

    expect(component.isFaqOpen(testId)).toBe(false);

    component.toggleFaq(testId);
    expect(component.isFaqOpen(testId)).toBe(true);

    component.toggleFaq(testId);
    expect(component.isFaqOpen(testId)).toBe(false);
  });

  it('deve abrir e fechar o modal com detalhes da norma jurídica selecionada', () => {
    const component = new ManualsView();
    const norm = component.legalNorms[0];

    expect(component.selectedNormForModal()).toBeNull();

    component.openNormModal(norm);
    expect(component.selectedNormForModal()?.id).toBe(norm.id);

    component.closeNormModal();
    expect(component.selectedNormForModal()).toBeNull();
  });
});
