import '@angular/compiler';
import { describe, it, expect, beforeEach } from 'vitest';
import { Injector } from '@angular/core';
import { AuthService } from '../services/auth';
import { VacationService } from '../services/vacation';
import { dbStore } from '../../server/db/store';

describe('SGEF — Virada de Ano / Nova Escala e Isolamento por Exercício', () => {
  let injector: Injector;
  let vacationService: VacationService;

  beforeEach(() => {
    injector = Injector.create({
      providers: [
        { provide: VacationService, useClass: VacationService },
        { provide: AuthService, useClass: AuthService },
      ],
    });
    vacationService = injector.get(VacationService);
    dbStore.resetDatabase();
  });

  it('deve isolar o quadro de servidores por exercício e escola', () => {
    const schoolId = 'esc-97012';
    vacationService.setSchool(schoolId);
    vacationService.setExerciseYear(2027);

    const staff2027 = vacationService.currentSchoolStaff();
    expect(staff2027.length).toBeGreaterThan(0);

    // Exercício 2028 deve iniciar sem registros automáticos
    vacationService.setExerciseYear(2028);
    expect(vacationService.currentSchoolStaff().length).toBe(0);

    // Inclusão direta em 2028 não deve afetar 2027
    const new2028 = vacationService.addStaff({
      masp: '9.876.543-2',
      name: 'SERVIDOR NOVO 2028',
      adm: '01',
      email: 'servidor.novo2028@educacao.mg.gov.br',
      role: 'Assistente Técnico de Educação Básica (ATB)',
      cargoFormal: 'ATBD1/A',
      roleCategory: 'Administrativo',
      department: 'Secretaria Escolar',
      schoolId,
      admissionDate: '2028-02-01',
      contractType: 'Efetivo',
      exerciseYear: 2028,
    });

    expect(vacationService.getStaffBySchoolAndYear(schoolId, 2028).some((s) => s.id === new2028.id)).toBe(true);
    expect(vacationService.getStaffBySchoolAndYear(schoolId, 2027).some((s) => s.id === new2028.id)).toBe(false);
  });

  it('deve copiar servidores selecionados preservando dados originais, sem duplicar MASP e sem gerar escalas automáticas', () => {
    const schoolId = 'esc-97012';
    const staff2027 = vacationService.getStaffBySchoolAndYear(schoolId, 2027);
    const schedules2027Before = vacationService.getSchedulesBySchoolAndYear(schoolId, 2027);
    const selectedSubset = staff2027.slice(0, 2);

    // Copia apenas 2 servidores para 2028
    const firstCopy = vacationService.copyStaffToExerciseYear({
      schoolId,
      originYear: 2027,
      targetYear: 2028,
      staffIds: selectedSubset.map((s) => s.id),
    });

    expect(firstCopy.copiedCount).toBe(2);
    expect(firstCopy.skippedCount).toBe(0);
    expect(firstCopy.copiedStaff.every((s) => s.exerciseYear === 2028)).toBe(true);
    expect(firstCopy.copiedStaff.every((s) => s.sourceStaffId !== undefined)).toBe(true);

    // Verifica que todas as informações cadastrais foram preservadas na cópia
    expect(firstCopy.copiedStaff[0].name).toBe(selectedSubset[0].name);
    expect(firstCopy.copiedStaff[0].masp).toBe(selectedSubset[0].masp);
    expect(firstCopy.copiedStaff[0].department).toBe(selectedSubset[0].department);

    // Nenhuma escala de férias deve ser gerada automaticamente em 2028
    expect(vacationService.getSchedulesBySchoolAndYear(schoolId, 2028).length).toBe(0);

    // Tentar copiar novamente os mesmos servidores deve bloquear duplicidade
    const secondCopy = vacationService.copyStaffToExerciseYear({
      schoolId,
      originYear: 2027,
      targetYear: 2028,
      staffIds: selectedSubset.map((s) => s.id),
    });

    expect(secondCopy.copiedCount).toBe(0);
    expect(secondCopy.skippedCount).toBe(2);
    expect(vacationService.getStaffBySchoolAndYear(schoolId, 2028).length).toBe(2);

    // Mesmo com formato de MASP diferente (sem pontos/hífen), não deve duplicar
    vacationService.addStaff({
      masp: selectedSubset[0].masp.replace(/\D/g, ''),
      name: 'DUPLICATA FORMATO',
      adm: '01',
      email: 'duplicata.formato@educacao.mg.gov.br',
      role: 'ATB',
      cargoFormal: 'ATBD1/A',
      roleCategory: 'Administrativo',
      department: 'Secretaria Escolar',
      schoolId,
      admissionDate: '2020-01-01',
      contractType: 'Efetivo',
      exerciseYear: 2027,
    });
    const dupCheck = vacationService.copyStaffToExerciseYear({
      schoolId,
      originYear: 2027,
      targetYear: 2028,
      staffIds: vacationService.getStaffBySchoolAndYear(schoolId, 2027).map((s) => s.id),
    });
    expect(dupCheck.skippedCount).toBeGreaterThanOrEqual(3);

    // Dados históricos de 2027 permanecem intactos
    expect(vacationService.getSchedulesBySchoolAndYear(schoolId, 2027).length).toBe(schedules2027Before.length);
  });

  it('deve manter alterações e exclusões em 2028 totalmente isoladas do exercício anterior (2027)', () => {
    const schoolId = 'esc-97012';
    const orig = vacationService.getStaffBySchoolAndYear(schoolId, 2027)[0];
    const origName = orig.name;

    const { copiedStaff } = vacationService.copyStaffToExerciseYear({
      schoolId,
      originYear: 2027,
      targetYear: 2028,
      staffIds: [orig.id],
    });
    const clone2028 = copiedStaff[0];

    // Edita o registro em 2028
    vacationService.updateStaff({
      ...clone2028,
      name: 'NOME ATUALIZADO EM 2028',
      department: 'Diretoria / Gestão',
    });

    const reloaded2027 = vacationService.getStaffBySchoolAndYear(schoolId, 2027).find((s) => s.id === orig.id);
    const reloaded2028 = vacationService.getStaffBySchoolAndYear(schoolId, 2028).find((s) => s.id === clone2028.id);

    expect(reloaded2027?.name).toBe(origName);
    expect(reloaded2028?.name).toBe('NOME ATUALIZADO EM 2028');
    expect(reloaded2028?.department).toBe('Diretoria / Gestão');

    // Exclui o servidor da base de 2028; 2027 deve permanecer intacto
    vacationService.deleteStaff(clone2028.id);

    expect(vacationService.getStaffBySchoolAndYear(schoolId, 2028).some((s) => s.id === clone2028.id)).toBe(false);
    expect(vacationService.getStaffBySchoolAndYear(schoolId, 2027).some((s) => s.id === orig.id)).toBe(true);
  });

  it('deve impedir cópia quando o ano de destino for igual ou anterior ao ano de origem', () => {
    const schoolId = 'esc-97012';
    const staff2027 = vacationService.getStaffBySchoolAndYear(schoolId, 2027);

    const sameYear = vacationService.copyStaffToExerciseYear({
      schoolId,
      originYear: 2027,
      targetYear: 2027,
      staffIds: staff2027.map((s) => s.id),
    });
    expect(sameYear.copiedCount).toBe(0);

    const pastYear = vacationService.copyStaffToExerciseYear({
      schoolId,
      originYear: 2027,
      targetYear: 2026,
      staffIds: staff2027.map((s) => s.id),
    });
    expect(pastYear.copiedCount).toBe(0);
  });

  it('deve isolar cadastros por ano e excluir por ID no dbStore do backend', () => {
    dbStore.addStaffMember({
      id: 'srv-2027-1',
      masp: '111222-3',
      name: 'Servidora 2027',
      adm: 1,
      email: 'servidora.2027@educacao.mg.gov.br',
      role: 'ATB',
      cargoFormal: 'ATBD1/A',
      roleCategory: 'Administrativo',
      department: 'Secretaria Escolar',
      schoolId: 'esc-96792',
      admissionDate: '2020-01-01',
      contractType: 'Efetivo',
      exerciseYear: 2027,
    });

    dbStore.addStaffMember({
      id: 'srv-2028-1',
      masp: '111222-3',
      name: 'Servidora 2028',
      adm: 1,
      email: 'servidora.2028@educacao.mg.gov.br',
      role: 'Secretária Escolar',
      cargoFormal: 'SEC-ESC',
      roleCategory: 'Gestão',
      department: 'Secretaria Escolar',
      schoolId: 'esc-96792',
      admissionDate: '2020-01-01',
      contractType: 'Efetivo',
      exerciseYear: 2028,
      sourceStaffId: 'srv-2027-1',
    });

    expect(dbStore.getStaffBySchool('esc-96792', 2027).length).toBe(1);
    expect(dbStore.getStaffBySchool('esc-96792', 2028).length).toBe(1);

    dbStore.deleteStaffMember('srv-2028-1');
    expect(dbStore.getStaffBySchool('esc-96792', 2028).length).toBe(0);
    expect(dbStore.getStaffBySchool('esc-96792', 2027).length).toBe(1);
  });
});
