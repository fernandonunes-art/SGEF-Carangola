import { Router, Request, Response } from 'express';
import { db } from '../db/index.js';

export const vacationRouter = Router();

// GET /api/servidores - Listar todos os servidores por escola e exercício opcional
vacationRouter.get('/servidores', async (req: Request, res: Response) => {
  try {
    const { escola_id, ano_exercicio } = req.query;
    let queryText = 'SELECT * FROM servidores';
    const params: unknown[] = [];

    if (escola_id && ano_exercicio) {
      queryText += ' WHERE escola_id = $1 AND ano_exercicio = $2';
      params.push(String(escola_id), Number(ano_exercicio));
    } else if (escola_id) {
      queryText += ' WHERE escola_id = $1';
      params.push(String(escola_id));
    } else if (ano_exercicio) {
      queryText += ' WHERE ano_exercicio = $1';
      params.push(Number(ano_exercicio));
    }

    queryText += ' ORDER BY nome ASC';
    const result = await db.query(queryText, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Erro ao buscar servidores:', error);
    res.status(500).json({ error: 'Erro interno do servidor ao carregar quadro de pessoal.' });
  }
});

// POST /api/servidores - Cadastrar/Atualizar Servidor por exercício
vacationRouter.post('/servidores', async (req: Request, res: Response) => {
  try {
    const {
      id, masp, nome, adm, cargo, cargo_formal, role_category,
      department, vinculo, data_admissao, escola_id, ano_exercicio,
      source_servidor_id, email, phone
    } = req.body;
    
    const queryText = `
      INSERT INTO servidores (
        id, masp, nome, adm, cargo, cargo_formal, role_category,
        department, vinculo, data_admissao, escola_id, ano_exercicio,
        source_servidor_id, email, phone
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      ON CONFLICT (masp, escola_id, ano_exercicio) DO UPDATE SET
        nome = EXCLUDED.nome,
        cargo = EXCLUDED.cargo,
        cargo_formal = EXCLUDED.cargo_formal,
        role_category = EXCLUDED.role_category,
        department = EXCLUDED.department,
        vinculo = EXCLUDED.vinculo,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *;
    `;
    
    const result = await db.query(queryText, [
      id, masp, nome, adm, cargo, cargo_formal, role_category || 'Administrativo',
      department || 'Secretaria Escolar', vinculo, data_admissao, escola_id,
      Number(ano_exercicio) || 2027, source_servidor_id || null, email, phone
    ]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao salvar servidor:', error);
    res.status(500).json({ error: 'Erro interno ao salvar dados do servidor.' });
  }
});

// GET /api/escalas - Listar escalas de férias por escola e exercício
vacationRouter.get('/escalas', async (req: Request, res: Response) => {
  try {
    const { escola_id, ano_exercicio } = req.query;
    let queryText = 'SELECT ef.*, s.nome as servidor_nome, s.masp, s.cargo FROM escalas_ferias ef JOIN servidores s ON ef.servidor_id = s.id';
    const params: unknown[] = [];

    if (escola_id && ano_exercicio) {
      queryText += ' WHERE ef.escola_id = $1 AND ef.ano_exercicio = $2';
      params.push(String(escola_id), Number(ano_exercicio));
    }

    queryText += ' ORDER BY ef.created_at DESC';
    const result = await db.query(queryText, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Erro ao buscar escalas:', error);
    res.status(500).json({ error: 'Erro interno ao carregar escalas de férias.' });
  }
});

// POST /api/escalas - Salvar ou atualizar escala de férias
vacationRouter.post('/escalas', async (req: Request, res: Response) => {
  try {
    const {
      id, servidor_id, escola_id, ano_exercicio, fracionamento,
      dias_uteis_total, data_inicio_1, data_fim_1, dias_uteis_1,
      data_inicio_2, data_fim_2, dias_uteis_2, data_retorno, status
    } = req.body;

    const queryText = `
      INSERT INTO escalas_ferias (
        id, servidor_id, escola_id, ano_exercicio, fracionamento,
        dias_uteis_total, data_inicio_1, data_fim_1, dias_uteis_1,
        data_inicio_2, data_fim_2, dias_uteis_2, data_retorno, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (id) DO UPDATE SET
        fracionamento = EXCLUDED.fracionamento,
        data_inicio_1 = EXCLUDED.data_inicio_1,
        data_fim_1 = EXCLUDED.data_fim_1,
        dias_uteis_1 = EXCLUDED.dias_uteis_1,
        data_inicio_2 = EXCLUDED.data_inicio_2,
        data_fim_2 = EXCLUDED.data_fim_2,
        dias_uteis_2 = EXCLUDED.dias_uteis_2,
        data_retorno = EXCLUDED.data_retorno,
        status = EXCLUDED.status,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *;
    `;

    const result = await db.query(queryText, [
      id, servidor_id, escola_id, ano_exercicio, fracionamento,
      dias_uteis_total, data_inicio_1, data_fim_1, dias_uteis_1,
      data_inicio_2, data_fim_2, dias_uteis_2, data_retorno, status || 'RASCUNHO'
    ]);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao salvar escala de férias:', error);
    res.status(500).json({ error: 'Erro interno ao salvar escala de férias.' });
  }
});
