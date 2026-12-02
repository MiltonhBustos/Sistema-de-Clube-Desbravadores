// database/seedData.js
// Dados oficiais e auditados do Desbravador Milton (80 na faixa + 5 metas separadas)

const areasData = [
  { codigo: 'AR', nome: 'Atividades Recreativas', cor: '#059669', icone: 'recreativas' },
  { codigo: 'EN', nome: 'Estudo da Natureza', cor: '#047857', icone: 'natureza' },
  { codigo: 'EB', nome: 'Ensinos Bíblicos', cor: '#4f46e5', icone: 'ensinos-biblicos' },
  { codigo: 'AM', nome: 'Atividades Missionárias', cor: '#2563eb', icone: 'missionarias' },
  { codigo: 'AV', nome: 'Atividades Profissionais', cor: '#dc2626', icone: 'profissionais' },
  { codigo: 'CS', nome: 'Ciência e Saúde', cor: '#7c3aed', icone: 'saude' },
  { codigo: 'HM', nome: 'Artes e Habilidades Manuais', cor: '#d97706', icone: 'manuais' }
];

// 80 Especialidades na Faixa em Ordem Alfabética Rigorosa (70 no SGC + 10 Pendentes no SGC)
const especialidadesFaixa = [
  { nome: 'Acampamento 1', area: 'Atividades Recreativas', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AR-001', obs: 'Regularizada no SGC' },
  { nome: 'Acampamento 2', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-002', obs: 'Regularizada no SGC' },
  { nome: 'Acampamento 3', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-003', obs: 'Regularizada no SGC' },
  { nome: 'Acampamento 4', area: 'Atividades Recreativas', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AR-004', obs: 'Regularizada no SGC' },
  { nome: 'Acampamento em baixas temperaturas', area: 'Atividades Recreativas', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AR-064', obs: 'Regularizada no SGC' },
  { nome: 'Acampamento seguro', area: 'Atividades Recreativas', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AR-044', obs: 'Regularizada no SGC' },
  { nome: 'Acampamento seguro avançado', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-045', obs: 'Regularizada no SGC' },
  { nome: 'Anfíbios', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 0, codigo_dsa: 'EN-001', obs: 'Pendente de homologação no SGC' },
  { nome: 'Arqueologia bíblica', area: 'Atividades Missionárias', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AM-026', obs: 'Regularizada no SGC' },
  { nome: 'Arte de acampar', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-005', obs: 'Regularizada no SGC' },
  { nome: 'Arte de contar histórias cristãs', area: 'Atividades Missionárias', dificuldade: 'Fácil', no_sgc: 0, codigo_dsa: 'AM-001', obs: 'Pendente de homologação no SGC' },
  { nome: 'Astronomia', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'EN-005', obs: 'Regularizada no SGC' },
  { nome: 'Atletismo', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-006', obs: 'Regularizada no SGC' },
  { nome: 'Basquete', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-008', obs: 'Regularizada no SGC' },
  { nome: 'Batismo', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 0, codigo_dsa: 'EB-002', obs: 'Pendente de homologação no SGC' },
  { nome: 'Cactos', area: 'Estudo da Natureza', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EN-009', obs: 'Regularizada no SGC' },
  { nome: 'Cactos avançado', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'EN-010', obs: 'Regularizada no SGC' },
  { nome: 'Cães', area: 'Estudo da Natureza', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EN-012', obs: 'Regularizada no SGC' },
  { nome: 'Camelos', area: 'Estudo da Natureza', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EN-011', obs: 'Regularizada no SGC' },
  { nome: 'Campori seguro', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-062', obs: 'Regularizada no SGC' },
  { nome: 'Ceia do senhor', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 0, codigo_dsa: 'EB-003', obs: 'Pendente de homologação no SGC' },
  { nome: 'Cidadania Cristã', area: 'Atividades Missionárias', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AM-002', obs: 'Regularizada no SGC' },
  { nome: 'Colecionador', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 0, codigo_dsa: 'HM-021', obs: 'Pendente de homologação no SGC' },
  { nome: 'Computação 1', area: 'Atividades Profissionais', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AV-012', obs: 'Regularizada no SGC' },
  { nome: 'Computação 2', area: 'Atividades Profissionais', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AV-013', obs: 'Regularizada no SGC' },
  { nome: 'Computação 3', area: 'Atividades Profissionais', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AV-014', obs: 'Regularizada no SGC' },
  { nome: 'Computação 4', area: 'Atividades Profissionais', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AV-015', obs: 'Regularizada no SGC' },
  { nome: 'Computação 5', area: 'Atividades Profissionais', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AV-016', obs: 'Regularizada no SGC' },
  { nome: 'Conduta cristã', area: 'Atividades Missionárias', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AM-003', obs: 'Regularizada no SGC' },
  { nome: 'Criação de mundo', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-004', obs: 'Regularizada no SGC' },
  { nome: 'Crítico de mídia', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 0, codigo_dsa: 'HM-023', obs: 'Pendente de homologação no SGC' },
  { nome: 'Desenvolvimento de software', area: 'Atividades Profissionais', dificuldade: 'Difícil', no_sgc: 0, codigo_dsa: 'AV-081', obs: 'Pendente de homologação no SGC' },
  { nome: 'Deus Espírito Santo', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-005', obs: 'Regularizada no SGC' },
  { nome: 'Deus Filho', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-006', obs: 'Regularizada no SGC' },
  { nome: 'Deus Pai', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-007', obs: 'Regularizada no SGC' },
  { nome: 'Dinossauros', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'EN-016', obs: 'Regularizada no SGC' },
  { nome: 'Ecologia', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'EN-018', obs: 'Regularizada no SGC' },
  { nome: 'Energias renováveis', area: 'Ciência e Saúde', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'CS-027', obs: 'Regularizada no SGC' },
  { nome: 'Escalada em árvores', area: 'Atividades Recreativas', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AR-081', obs: 'Regularizada no SGC' },
  { nome: 'Escrituras sagradas', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-008', obs: 'Regularizada no SGC' },
  { nome: 'Esportes adaptados', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-080', obs: 'Regularizada no SGC' },
  { nome: 'Evolução em ordem unida', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-078', obs: 'Regularizada no SGC' },
  { nome: 'Fanfarra', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'HM-028', obs: 'Regularizada no SGC' },
  { nome: 'Felinos', area: 'Estudo da Natureza', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EN-020', obs: 'Regularizada no SGC' },
  { nome: 'Fogueira e cozinha ao ar livre', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-019', obs: 'Regularizada no SGC' },
  { nome: 'Futebol', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-020', obs: 'Regularizada no SGC' },
  { nome: 'Futsal', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-021', obs: 'Regularizada no SGC' },
  { nome: 'Handebol', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-024', obs: 'Regularizada no SGC' },
  { nome: 'Higiene oral', area: 'Ciência e Saúde', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'CS-009', obs: 'Regularizada no SGC' },
  { nome: 'Higiene oral avançado', area: 'Ciência e Saúde', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'CS-010', obs: 'Regularizada no SGC' },
  { nome: 'Internet', area: 'Atividades Profissionais', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AV-048', obs: 'Regularizada no SGC' },
  { nome: 'Lei de Deus', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-009', obs: 'Regularizada no SGC' },
  { nome: 'Lettering', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 0, codigo_dsa: 'HM-118', obs: 'Pendente de homologação no SGC' },
  { nome: 'Mamíferos', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'EN-030', obs: 'Regularizada no SGC' },
  { nome: 'Marcação bíblica', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-010', obs: 'Regularizada no SGC' },
  { nome: 'Música', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'HM-047', obs: 'Regularizada no SGC' },
  { nome: 'Natação 1', area: 'Atividades Recreativas', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AR-030', obs: 'Regularizada no SGC' },
  { nome: 'Natação 2', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-031', obs: 'Regularizada no SGC' },
  { nome: 'Nós e amarras', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'HM-048', obs: 'Regularizada no SGC' },
  { nome: 'Nova Terra', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-011', obs: 'Regularizada no SGC' },
  { nome: 'Ordem unida', area: 'Atividades Recreativas', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AR-033', obs: 'Regularizada no SGC' },
  { nome: 'Ordem unida Avançado', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-034', obs: 'Regularizada no SGC' },
  { nome: 'Ordem unida instrutor', area: 'Atividades Recreativas', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AR-079', obs: 'Regularizada no SGC' },
  { nome: 'Primeiros socorros avançado', area: 'Ciência e Saúde', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'CS-018', obs: 'Regularizada no SGC' },
  { nome: 'Primeiros socorros básico', area: 'Ciência e Saúde', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'CS-016', obs: 'Regularizada no SGC' },
  { nome: 'Primeiros socorros intermediário', area: 'Ciência e Saúde', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'CS-017', obs: 'Regularizada no SGC' },
  { nome: 'Répteis', area: 'Estudo da Natureza', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EN-042', obs: 'Regularizada no SGC' },
  { nome: 'Resgate básico', area: 'Ciência e Saúde', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'CS-019', obs: 'Regularizada no SGC' },
  { nome: 'Sábado', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-012', obs: 'Regularizada no SGC' },
  { nome: 'Segunda Vinda de Cristo', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-013', obs: 'Regularizada no SGC' },
  { nome: 'Sementes', area: 'Estudo da Natureza', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'EN-046', obs: 'Regularizada no SGC' },
  { nome: 'Tênis de mesa', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-048', obs: 'Regularizada no SGC' },
  { nome: 'Torno mecânico', area: 'Atividades Profissionais', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AV-068', obs: 'Regularizada no SGC' },
  { nome: 'Trânsito seguro', area: 'Atividades Profissionais', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'AV-073', obs: 'Regularizada no SGC' },
  { nome: 'Trindade', area: 'Ensinos Bíblicos', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EB-001', obs: 'Regularizada no SGC' },
  { nome: 'Tubarões', area: 'Estudo da Natureza', dificuldade: 'Fácil', no_sgc: 1, codigo_dsa: 'EN-052', obs: 'Regularizada no SGC' },
  { nome: 'Vida silvestre', area: 'Atividades Recreativas', dificuldade: 'Difícil', no_sgc: 1, codigo_dsa: 'AR-055', obs: 'Regularizada no SGC' },
  { nome: 'Violão', area: 'Artes e Habilidades Manuais', dificuldade: 'Médio', no_sgc: 0, codigo_dsa: 'HM-064', obs: 'Pendente de homologação no SGC' },
  { nome: 'Vôlei', area: 'Atividades Recreativas', dificuldade: 'Médio', no_sgc: 1, codigo_dsa: 'AR-056', obs: 'Regularizada no SGC' },
  { nome: 'Web design', area: 'Atividades Profissionais', dificuldade: 'Médio', no_sgc: 0, codigo_dsa: 'AV-082', obs: 'Pendente de homologação no SGC' }
];

// 5 Metas Separadas (Quero Fazer) - NUNCA somadas às 80 da faixa!
const especialidadesMetas = [
  { nome: 'Habilidades em Matemática I', area: 'Ciência e Saúde', dificuldade: 'Médio', codigo_dsa: 'CS-031', arquivo_docx: '02_CADERNOS_MANUSCRITOS/CS-031_HABILIDADES_EM_MATEMATICA_I.docx', obs: 'Caderno de respostas em Word (.docx) pronto para estudo' },
  { nome: 'Habilidades em Matemática II', area: 'Ciência e Saúde', dificuldade: 'Médio', codigo_dsa: 'CS-032', arquivo_docx: '02_CADERNOS_MANUSCRITOS/CS-032_HABILIDADES_EM_MATEMATICA_II.docx', obs: 'Caderno de respostas em Word (.docx) pronto para estudo' },
  { nome: 'Habilidades em Matemática III', area: 'Ciência e Saúde', dificuldade: 'Médio', codigo_dsa: 'CS-033', arquivo_docx: '02_CADERNOS_MANUSCRITOS/CS-033_HABILIDADES_EM_MATEMATICA_III.docx', obs: 'Caderno de respostas em Word (.docx) pronto para estudo' },
  { nome: 'Habilidades em Matemática IV', area: 'Ciência e Saúde', dificuldade: 'Médio', codigo_dsa: 'CS-034', arquivo_docx: '02_CADERNOS_MANUSCRITOS/CS-034_HABILIDADES_EM_MATEMATICA_IV.docx', obs: 'Caderno de respostas em Word (.docx) pronto para estudo' },
  { nome: 'Zoonoses', area: 'Ciência e Saúde', dificuldade: 'Médio', codigo_dsa: 'CS-043', arquivo_docx: '02_CADERNOS_MANUSCRITOS/CS-043_ZOONOSES.docx', obs: '7ª especialidade de saúde: desbloqueia o Mestrado em Saúde (ME-011)' }
];

// Mestrados Oficiais
const mestradosData = [
  { codigo: 'ME-001', nome: 'Mestrado em Zoologia', area: 'Estudo da Natureza', icone: 'zoologia', requisito_qtd: 7, conquistado: 1, descricao: 'Agrupamento oficial da área de estudo da fauna.' },
  { codigo: 'ME-002', nome: 'Mestrado em Esportes', area: 'Atividades Recreativas', icone: 'esportes', requisito_qtd: 7, conquistado: 1, descricao: 'Agrupamento oficial de modalidades esportivas.' },
  { codigo: 'ME-003', nome: 'Mestrado em Atividades Recreativas', area: 'Atividades Recreativas', icone: 'recreativas', requisito_qtd: 7, conquistado: 1, descricao: 'Agrupamento oficial de habilidades de liderança recreativa.' },
  { codigo: 'ME-004', nome: 'Mestrado em Vida Campestre', area: 'Atividades Recreativas', icone: 'campestre', requisito_qtd: 7, conquistado: 1, descricao: 'Agrupamento oficial de acampamento e pioneiria.' },
  { codigo: 'ME-005', nome: 'Mestrado em Ciência e Tecnologia', area: 'Atividades Profissionais', icone: 'tecnologia', requisito_qtd: 7, conquistado: 1, descricao: 'Agrupamento oficial de ciências exatas e computação.' },
  { codigo: 'ME-006', nome: 'Mestrado em Ensinos Bíblicos', area: 'Ensinos Bíblicos', icone: 'biblicos', requisito_qtd: 7, conquistado: 1, descricao: 'Agrupamento oficial de doutrinas bíblicas e fundamentos de fé.' },
  { codigo: 'ME-011', nome: 'Mestrado em Saúde', area: 'Ciência e Saúde', icone: 'saude', requisito_qtd: 7, conquistado: 0, descricao: 'Requer 7 especialidades válidas. Atualmente: 6 concluídas. Concluir Zoonoses (CS-043) desbloqueará este mestrado.' }
];

module.exports = {
  areasData,
  especialidadesFaixa,
  especialidadesMetas,
  mestradosData
};
