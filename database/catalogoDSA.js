// database/catalogoDSA.js
// Catálogo Oficial Completo de Áreas, Divisões, Especialidades e Mestrados dos Desbravadores (DSA)

const fs = require('fs');
const path = require('path');
const { especialidadesFaixa, especialidadesMetas } = require('./seedData');

const catalogoAreas = [
  { codigo: 'AD', nome: 'ADRA', cor: '#0f766e', icone: 'adra' },
  { codigo: 'HM', nome: 'Artes e Habilidades Manuais', cor: '#d97706', icone: 'manuais' },
  { codigo: 'AA', nome: 'Atividades Agrícolas', cor: '#65a30d', icone: 'agricolas' },
  { codigo: 'HD', nome: 'Atividades Domésticas', cor: '#be185d', icone: 'domesticas' },
  { codigo: 'AM', nome: 'Atividades Missionárias', cor: '#2563eb', icone: 'missionarias' },
  { codigo: 'AV', nome: 'Atividades Profissionais', cor: '#dc2626', icone: 'profissionais' },
  { codigo: 'AR', nome: 'Atividades Recreativas', cor: '#059669', icone: 'recreativas' },
  { codigo: 'CS', nome: 'Ciência e Saúde', cor: '#7c3aed', icone: 'saude' },
  { codigo: 'EB', nome: 'Ensinos Bíblicos', cor: '#4f46e5', icone: 'ensinos-biblicos' },
  { codigo: 'EN', nome: 'Estudo da Natureza', cor: '#047857', icone: 'natureza' }
];

// Catálogo expandido de especialidades oficiais da DSA separadas por Área e Divisão
const especialidadesExtrasDSA = [
  // ================= ADRA =================
  { codigo_dsa: 'AD-001', nome: 'Alívio da fome', area: 'ADRA', divisao: 'Assistência Social e Comunitária', dificuldade: 'Fácil' },
  { codigo_dsa: 'AD-002', nome: 'Avaliação da comunidade', area: 'ADRA', divisao: 'Assistência Social e Comunitária', dificuldade: 'Médio' },
  { codigo_dsa: 'AD-003', nome: 'Serviço comunitário', area: 'ADRA', divisao: 'Assistência Social e Comunitária', dificuldade: 'Fácil' },
  { codigo_dsa: 'AD-004', nome: 'Resposta a emergências e desastres', area: 'ADRA', divisao: 'Emergências e Refugiados', dificuldade: 'Médio' },
  { codigo_dsa: 'AD-005', nome: 'Resposta a emergências e desastres - avançado', area: 'ADRA', divisao: 'Emergências e Refugiados', dificuldade: 'Difícil' },
  { codigo_dsa: 'AD-006', nome: 'Alfabetização', area: 'ADRA', divisao: 'Assistência Social e Comunitária', dificuldade: 'Médio' },
  { codigo_dsa: 'AD-007', nome: 'Conflito e reconciliação', area: 'ADRA', divisao: 'Assistência Social e Comunitária', dificuldade: 'Médio' },
  { codigo_dsa: 'AD-008', nome: 'Reassentamento de refugiados', area: 'ADRA', divisao: 'Emergências e Refugiados', dificuldade: 'Médio' },
  { codigo_dsa: 'AD-009', nome: 'Desenvolvimento comunitário', area: 'ADRA', divisao: 'Assistência Social e Comunitária', dificuldade: 'Difícil' },

  // ================= ATIVIDADES AGRÍCOLAS =================
  { codigo_dsa: 'AA-001', nome: 'Agricultura', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-002', nome: 'Apicultura', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-003', nome: 'Avicultura', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Fácil' },
  { codigo_dsa: 'AA-004', nome: 'Bovinocultura', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-005', nome: 'Criação de cavalos', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-006', nome: 'Criação de gado leiteiro', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-007', nome: 'Floricultura', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Fácil' },
  { codigo_dsa: 'AA-008', nome: 'Fruticultura', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-009', nome: 'Jardinagem e horticultura', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Fácil' },
  { codigo_dsa: 'AA-010', nome: 'Criação de ovelhas', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-011', nome: 'Criação de pombos', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Fácil' },
  { codigo_dsa: 'AA-012', nome: 'Pomares', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-013', nome: 'Agricultura de subsistência', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-014', nome: 'Caprinocultura', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-015', nome: 'Pesca', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Fácil' },
  { codigo_dsa: 'AA-016', nome: 'Piscicultura', area: 'Atividades Agrícolas', divisao: 'Pecuária e Criação Animal', dificuldade: 'Médio' },
  { codigo_dsa: 'AA-017', nome: 'Silvicultura', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Difícil' },
  { codigo_dsa: 'AA-018', nome: 'Olericultura', area: 'Atividades Agrícolas', divisao: 'Agricultura e Cultivo', dificuldade: 'Médio' },

  // ================= ENSINOS BÍBLICOS =================
  { codigo_dsa: 'EB-014', nome: 'Escatologia bíblica', area: 'Ensinos Bíblicos', divisao: 'Doutrinas Bíblicas Fundamentais', dificuldade: 'Difícil' },
  { codigo_dsa: 'EB-015', nome: 'Profecias bíblicas', area: 'Ensinos Bíblicos', divisao: 'Estudo e Prática Bíblica', dificuldade: 'Difícil' },
  { codigo_dsa: 'EB-016', nome: 'Parábolas de Jesus', area: 'Ensinos Bíblicos', divisao: 'Estudo e Prática Bíblica', dificuldade: 'Fácil' },
  { codigo_dsa: 'EB-017', nome: 'Milagres de Jesus', area: 'Ensinos Bíblicos', divisao: 'Estudo e Prática Bíblica', dificuldade: 'Fácil' },
  { codigo_dsa: 'EB-018', nome: 'Livros poéticos e sapienciais', area: 'Ensinos Bíblicos', divisao: 'Estudo e Prática Bíblica', dificuldade: 'Médio' },
  { codigo_dsa: 'EB-019', nome: 'Pentateuco', area: 'Ensinos Bíblicos', divisao: 'Estudo e Prática Bíblica', dificuldade: 'Médio' },
  { codigo_dsa: 'EB-020', nome: 'Evangelhos', area: 'Ensinos Bíblicos', divisao: 'Estudo e Prática Bíblica', dificuldade: 'Fácil' },
  { codigo_dsa: 'EB-021', nome: 'Apocalipse', area: 'Ensinos Bíblicos', divisao: 'Doutrinas Bíblicas Fundamentais', dificuldade: 'Difícil' },

  // ================= ATIVIDADES MISSIONÁRIAS =================
  { codigo_dsa: 'AM-004', nome: 'Colportagem', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-005', nome: 'Dramatização cristã', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Fácil' },
  { codigo_dsa: 'AM-006', nome: 'Etnologia missionária', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-007', nome: 'Evangelismo pessoal', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-008', nome: 'Liderança juvenil', area: 'Atividades Missionárias', divisao: 'Cidadania e Vida Cristã', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-009', nome: 'Língua de sinais (Libras)', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-010', nome: 'Língua de sinais - avançado', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Difícil' },
  { codigo_dsa: 'AM-011', nome: 'Mordomia', area: 'Atividades Missionárias', divisao: 'Cidadania e Vida Cristã', dificuldade: 'Fácil' },
  { codigo_dsa: 'AM-012', nome: 'Temperança', area: 'Atividades Missionárias', divisao: 'Cidadania e Vida Cristã', dificuldade: 'Fácil' },
  { codigo_dsa: 'AM-013', nome: 'Testemunho juvenil', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Fácil' },
  { codigo_dsa: 'AM-014', nome: 'Vida familiar', area: 'Atividades Missionárias', divisao: 'Cidadania e Vida Cristã', dificuldade: 'Fácil' },
  { codigo_dsa: 'AM-015', nome: 'Santuário', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-016', nome: 'Pioneiros adventistas', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-017', nome: 'Aventuri para Cristo', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },
  { codigo_dsa: 'AM-018', nome: 'Pacificador', area: 'Atividades Missionárias', divisao: 'Cidadania e Vida Cristã', dificuldade: 'Fácil' },
  { codigo_dsa: 'AM-019', nome: 'Sonoplastia', area: 'Atividades Missionárias', divisao: 'Testemunho, História e Evangelismo', dificuldade: 'Médio' },

  // ================= ATIVIDADES DOMÉSTICAS =================
  { codigo_dsa: 'HD-001', nome: 'Arte culinária', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-002', nome: 'Arte culinária - avançado', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Médio' },
  { codigo_dsa: 'HD-003', nome: 'Congelamento de alimentos', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-004', nome: 'Costura básica', area: 'Atividades Domésticas', divisao: 'Economia e Cuidado Familiar', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-005', nome: 'Cuidado de bebês', area: 'Atividades Domésticas', divisao: 'Economia e Cuidado Familiar', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-006', nome: 'Desidratação de alimentos', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Médio' },
  { codigo_dsa: 'HD-007', nome: 'Economia doméstica', area: 'Atividades Domésticas', divisao: 'Economia e Cuidado Familiar', dificuldade: 'Médio' },
  { codigo_dsa: 'HD-008', nome: 'Lavanderia', area: 'Atividades Domésticas', divisao: 'Economia e Cuidado Familiar', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-009', nome: 'Nutrição', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-010', nome: 'Orçamento familiar', area: 'Atividades Domésticas', divisao: 'Economia e Cuidado Familiar', dificuldade: 'Médio' },
  { codigo_dsa: 'HD-011', nome: 'Panificação', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Fácil' },
  { codigo_dsa: 'HD-012', nome: 'Técnicas de fazer conservas', area: 'Atividades Domésticas', divisao: 'Culinária e Conservação', dificuldade: 'Médio' },

  // ================= ARTES E HABILIDADES MANUAIS =================
  { codigo_dsa: 'HM-001', nome: 'Automodelismo', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-005', nome: 'Cerâmica', area: 'Artes e Habilidades Manuais', divisao: 'Artes Plásticas e Design', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-006', nome: 'Cestaria', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-008', nome: 'Crochê', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-010', nome: 'Desenho e pintura', area: 'Artes e Habilidades Manuais', divisao: 'Artes Plásticas e Design', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-012', nome: 'Escultura', area: 'Artes e Habilidades Manuais', divisao: 'Artes Plásticas e Design', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-015', nome: 'Fotografia', area: 'Artes e Habilidades Manuais', divisao: 'Artes Plásticas e Design', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-049', nome: 'Nós e amarras - avançado', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Difícil' },
  { codigo_dsa: 'HM-050', nome: 'Origami', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Fácil' },
  { codigo_dsa: 'HM-051', nome: 'Origami - avançado', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-055', nome: 'Pintura em tecido', area: 'Artes e Habilidades Manuais', divisao: 'Artes Plásticas e Design', dificuldade: 'Fácil' },
  { codigo_dsa: 'HM-056', nome: 'Pintura em vidro', area: 'Artes e Habilidades Manuais', divisao: 'Artes Plásticas e Design', dificuldade: 'Fácil' },
  { codigo_dsa: 'HM-060', nome: 'Trabalhos em couro', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-061', nome: 'Trabalhos em feltro', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Fácil' },
  { codigo_dsa: 'HM-062', nome: 'Trabalhos em madeira', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-063', nome: 'Tricô', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-065', nome: 'Violão - avançado', area: 'Artes e Habilidades Manuais', divisao: 'Música e Instrumentos', dificuldade: 'Difícil' },
  { codigo_dsa: 'HM-066', nome: 'Canto', area: 'Artes e Habilidades Manuais', divisao: 'Música e Instrumentos', dificuldade: 'Médio' },
  { codigo_dsa: 'HM-067', nome: 'Piano / Teclado', area: 'Artes e Habilidades Manuais', divisao: 'Música e Instrumentos', dificuldade: 'Difícil' },
  { codigo_dsa: 'HM-068', nome: 'E.V.A.', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Fácil' },
  { codigo_dsa: 'HM-069', nome: 'Biscuit', area: 'Artes e Habilidades Manuais', divisao: 'Artesanato e Pioneiria Manual', dificuldade: 'Fácil' },

  // ================= ATIVIDADES PROFISSIONAIS =================
  { codigo_dsa: 'AV-001', nome: 'Administração', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-002', nome: 'Alvenaria', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-005', nome: 'Barbearia', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-007', nome: 'Biblioteconomia', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Fácil' },
  { codigo_dsa: 'AV-010', nome: 'Carpintaria', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-017', nome: 'Contabilidade', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-020', nome: 'Datilografia / Digitação', area: 'Atividades Profissionais', divisao: 'Tecnologia e Computação', dificuldade: 'Fácil' },
  { codigo_dsa: 'AV-023', nome: 'Eletricidade', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-024', nome: 'Eletrônica', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-025', nome: 'Encadernação', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-030', nome: 'Hidráulica', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-032', nome: 'Informática programável', area: 'Atividades Profissionais', divisao: 'Tecnologia e Computação', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-049', nome: 'Internet - avançado', area: 'Atividades Profissionais', divisao: 'Tecnologia e Computação', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-035', nome: 'Jornalismo', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-038', nome: 'Magistério', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-040', nome: 'Manutenção de bicicletas', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Fácil' },
  { codigo_dsa: 'AV-041', nome: 'Manutenção de computadores', area: 'Atividades Profissionais', divisao: 'Tecnologia e Computação', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-042', nome: 'Marcenaria', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Médio' },
  { codigo_dsa: 'AV-044', nome: 'Mecânica automotiva', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-055', nome: 'Primeiros cuidados na escola', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Fácil' },
  { codigo_dsa: 'AV-060', nome: 'Rádio amadorismo', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-064', nome: 'Soldagem', area: 'Atividades Profissionais', divisao: 'Mecânica, Elétrica e Ofícios', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-070', nome: 'Vendas', area: 'Atividades Profissionais', divisao: 'Comunicação e Gestão', dificuldade: 'Fácil' },
  { codigo_dsa: 'AV-083', nome: 'Robótica', area: 'Atividades Profissionais', divisao: 'Tecnologia e Computação', dificuldade: 'Difícil' },
  { codigo_dsa: 'AV-084', nome: 'Redes de computadores', area: 'Atividades Profissionais', divisao: 'Tecnologia e Computação', dificuldade: 'Difícil' },

  // ================= ATIVIDADES RECREATIVAS =================
  { codigo_dsa: 'AR-007', nome: 'Arco e flecha', area: 'Atividades Recreativas', divisao: 'Esportes Coletivos e Individuais', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-009', nome: 'Caiaque', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-010', nome: 'Canoagem', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-011', nome: 'Ciclismo', area: 'Atividades Recreativas', divisao: 'Esportes Coletivos e Individuais', dificuldade: 'Fácil' },
  { codigo_dsa: 'AR-012', nome: 'Ciclismo - avançado', area: 'Atividades Recreativas', divisao: 'Esportes Coletivos e Individuais', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-014', nome: 'Cultura física', area: 'Atividades Recreativas', divisao: 'Esportes Coletivos e Individuais', dificuldade: 'Fácil' },
  { codigo_dsa: 'AR-015', nome: 'Escalada', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-017', nome: 'Excursionismo pedestre', area: 'Atividades Recreativas', divisao: 'Acampamento e Vida Silvestre', dificuldade: 'Fácil' },
  { codigo_dsa: 'AR-018', nome: 'Excursionismo pedestre com mochila', area: 'Atividades Recreativas', divisao: 'Acampamento e Vida Silvestre', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-025', nome: 'Liderança campestre', area: 'Atividades Recreativas', divisao: 'Acampamento e Vida Silvestre', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-027', nome: 'Mapa e bússola / Orientação', area: 'Atividades Recreativas', divisao: 'Acampamento e Vida Silvestre', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-032', nome: 'Natação 3 - intermediário', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-035', nome: 'Natação 4 - avançado', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-036', nome: 'Navegação', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-038', nome: 'Pioneiria', area: 'Atividades Recreativas', divisao: 'Acampamento e Vida Silvestre', dificuldade: 'Médio' },
  { codigo_dsa: 'AR-039', nome: 'Pioneiria - avançado', area: 'Atividades Recreativas', divisao: 'Acampamento e Vida Silvestre', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-041', nome: 'Rapel', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-043', nome: 'Salvamento de afogados', area: 'Atividades Recreativas', divisao: 'Atividades Aquáticas e Aventura', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-050', nome: 'Triatlo', area: 'Atividades Recreativas', divisao: 'Esportes Coletivos e Individuais', dificuldade: 'Difícil' },
  { codigo_dsa: 'AR-060', nome: 'Xadrez', area: 'Atividades Recreativas', divisao: 'Esportes Coletivos e Individuais', dificuldade: 'Médio' },

  // ================= CIÊNCIA E SAÚDE =================
  { codigo_dsa: 'CS-001', nome: 'Alerta vermelho', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Fácil' },
  { codigo_dsa: 'CS-002', nome: 'Enfermagem caseira', area: 'Ciência e Saúde', divisao: 'Primeiros Socorros e Resgate', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-003', nome: 'Física', area: 'Ciência e Saúde', divisao: 'Ciências Exatas e Físicas', dificuldade: 'Difícil' },
  { codigo_dsa: 'CS-004', nome: 'Metodologia de estudo', area: 'Ciência e Saúde', divisao: 'Ciências Exatas e Físicas', dificuldade: 'Fácil' },
  { codigo_dsa: 'CS-005', nome: 'Óptica', area: 'Ciência e Saúde', divisao: 'Ciências Exatas e Físicas', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-006', nome: 'Química', area: 'Ciência e Saúde', divisao: 'Ciências Exatas e Físicas', dificuldade: 'Difícil' },
  { codigo_dsa: 'CS-007', nome: 'Reanimação cardiopulmonar (RCP)', area: 'Ciência e Saúde', divisao: 'Primeiros Socorros e Resgate', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-008', nome: 'Saúde e cura', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-011', nome: 'Ossos, músculos e articulações', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-012', nome: 'Sangue e defesas do corpo', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-013', nome: 'Coração e circulação', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-014', nome: 'Digestão', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Fácil' },
  { codigo_dsa: 'CS-015', nome: 'Hereditariedade', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Difícil' },
  { codigo_dsa: 'CS-020', nome: 'Cérebro e comportamento', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-022', nome: 'Prevenção de doenças tropicais', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },
  { codigo_dsa: 'CS-025', nome: 'Doação de sangue', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Fácil' },
  { codigo_dsa: 'CS-028', nome: 'Saúde mental', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Fácil' },
  { codigo_dsa: 'CS-030', nome: 'Sexualidade humana', area: 'Ciência e Saúde', divisao: 'Saúde Preventiva e Anatomia', dificuldade: 'Médio' },

  // ================= ESTUDO DA NATUREZA =================
  { codigo_dsa: 'EN-002', nome: 'Animais ameaçados de extinção', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-003', nome: 'Aracnídeos', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-004', nome: 'Arbustos', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-006', nome: 'Astronomia - avançado', area: 'Estudo da Natureza', divisao: 'Astronomia, Clima e Geologia', dificuldade: 'Difícil' },
  { codigo_dsa: 'EN-007', nome: 'Árvores', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-008', nome: 'Aves', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-013', nome: 'Cetáceos', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-014', nome: 'Climatologia', area: 'Estudo da Natureza', divisao: 'Astronomia, Clima e Geologia', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-015', nome: 'Conchas e moluscos', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-019', nome: 'Ecologia - avançado', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Difícil' },
  { codigo_dsa: 'EN-021', nome: 'Flores', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-022', nome: 'Fungos', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-023', nome: 'Geologia', area: 'Estudo da Natureza', divisao: 'Astronomia, Clima e Geologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-025', nome: 'Insetos', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-032', nome: 'Mariposas e borboletas', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-034', nome: 'Orquídeas', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-035', nome: 'Palmeiras', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-037', nome: 'Peixes', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Fácil' },
  { codigo_dsa: 'EN-043', nome: 'Rochas e minerais', area: 'Estudo da Natureza', divisao: 'Astronomia, Clima e Geologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-045', nome: 'Samambaias', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-053', nome: 'Vírus', area: 'Estudo da Natureza', divisao: 'Botânica e Ecologia', dificuldade: 'Médio' },
  { codigo_dsa: 'EN-055', nome: 'Aves de estimação', area: 'Estudo da Natureza', divisao: 'Zoologia e Vida Marinha', dificuldade: 'Fácil' }
];

// Função para classificar automaticamente a divisão das 85 especialidades já presentes em seedData
function inferirDivisao(nome, area) {
  const n = nome.toLowerCase();
  if (area === 'Ensinos Bíblicos') {
    if (n.includes('marcação') || n.includes('escrituras')) return 'Estudo e Prática Bíblica';
    return 'Doutrinas Bíblicas Fundamentais';
  }
  if (area === 'Atividades Missionárias') {
    if (n.includes('cidadania') || n.includes('conduta')) return 'Cidadania e Vida Cristã';
    return 'Testemunho, História e Evangelismo';
  }
  if (area === 'Atividades Recreativas') {
    if (n.includes('ordem unida')) return 'Ordem Unida e Liderança';
    if (n.includes('natação') || n.includes('escalada')) return 'Atividades Aquáticas e Aventura';
    if (n.includes('acampamento') || n.includes('acampar') || n.includes('campori') || n.includes('fogueira') || n.includes('vida silvestre')) return 'Acampamento e Vida Silvestre';
    return 'Esportes Coletivos e Individuais';
  }
  if (area === 'Estudo da Natureza') {
    if (n.includes('astronomia')) return 'Astronomia, Clima e Geologia';
    if (n.includes('cactos') || n.includes('ecologia') || n.includes('sementes')) return 'Botânica e Ecologia';
    return 'Zoologia e Vida Marinha';
  }
  if (area === 'Atividades Profissionais') {
    if (n.includes('computação') || n.includes('software') || n.includes('internet') || n.includes('web')) return 'Tecnologia e Computação';
    if (n.includes('trânsito')) return 'Comunicação e Gestão';
    return 'Mecânica, Elétrica e Ofícios';
  }
  if (area === 'Ciência e Saúde') {
    if (n.includes('socorros') || n.includes('resgate')) return 'Primeiros Socorros e Resgate';
    if (n.includes('matemática') || n.includes('energias')) return 'Ciências Exatas e Físicas';
    return 'Saúde Preventiva e Anatomia';
  }
  if (area === 'Artes e Habilidades Manuais') {
    if (n.includes('música') || n.includes('violão') || n.includes('fanfarra')) return 'Música e Instrumentos';
    if (n.includes('lettering') || n.includes('mídia')) return 'Artes Plásticas e Design';
    return 'Artesanato e Pioneiria Manual';
  }
  return 'Geral';
}

function buildCatalogoCompleto() {
  const map = new Map();

  // 1. Inserir primeiro todas as 80 da faixa + 5 metas de Milton (garante compatibilidade 100%)
  for (const item of [...especialidadesFaixa, ...especialidadesMetas]) {
    const key = `${item.area}::${item.nome.trim().toLowerCase()}`;
    map.set(key, {
      codigo_dsa: item.codigo_dsa,
      nome: item.nome.trim(),
      area: item.area,
      divisao: inferirDivisao(item.nome, item.area),
      dificuldade: item.dificuldade
    });
  }

  // 2. Inserir especialidades extras da DSA sem duplicar
  for (const item of especialidadesExtrasDSA) {
    const cleanNome = item.nome.trim();
    const key = `${item.area}::${cleanNome.toLowerCase()}`;
    if (!map.has(key)) {
      map.set(key, {
        codigo_dsa: item.codigo_dsa,
        nome: cleanNome,
        area: item.area,
        divisao: item.divisao,
        dificuldade: item.dificuldade
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Regras de avaliação dinâmica de Mestrados por Usuário
const definicoesMestrados = [
  {
    codigo: 'ME-001',
    nome: 'Mestrado em Zoologia',
    area: 'Estudo da Natureza',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades de fauna, vida marinha ou estudo animal.',
    filtro: (esp) => esp.area_nome === 'Estudo da Natureza' && [
      'anfíbios', 'cães', 'camelos', 'dinossauros', 'felinos', 'mamíferos', 'répteis', 'tubarões',
      'animais ameaçados de extinção', 'aracnídeos', 'aves', 'cetáceos', 'conchas e moluscos',
      'insetos', 'mariposas e borboletas', 'peixes', 'aves de estimação'
    ].includes(esp.nome.toLowerCase())
  },
  {
    codigo: 'ME-002',
    nome: 'Mestrado em Esportes',
    area: 'Atividades Recreativas',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades de modalidades esportivas e atletismo.',
    filtro: (esp) => esp.area_nome === 'Atividades Recreativas' && [
      'atletismo', 'basquete', 'esportes adaptados', 'futebol', 'futsal', 'handebol',
      'natação 1', 'natação 2', 'natação 3 - intermediário', 'natação 4 - avançado',
      'tênis de mesa', 'vôlei', 'ciclismo', 'ciclismo - avançado', 'cultura física', 'triatlo', 'arco e flecha'
    ].includes(esp.nome.toLowerCase())
  },
  {
    codigo: 'ME-003',
    nome: 'Mestrado em Atividades Recreativas',
    area: 'Atividades Recreativas',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades de recreação, liderança, ordem unida e aventura.',
    filtro: (esp) => esp.area_nome === 'Atividades Recreativas'
  },
  {
    codigo: 'ME-004',
    nome: 'Mestrado em Vida Campestre',
    area: 'Atividades Recreativas',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades de acampamento, fogueira, nós e vida silvestre.',
    filtro: (esp) => [
      'acampamento 1', 'acampamento 2', 'acampamento 3', 'acampamento 4',
      'acampamento em baixas temperaturas', 'acampamento seguro', 'acampamento seguro avançado',
      'arte de acampar', 'campori seguro', 'escalada em árvores', 'fogueira e cozinha ao ar livre',
      'nós e amarras', 'nós e amarras - avançado', 'vida silvestre', 'pioneiria', 'pioneiria - avançado',
      'excursionismo pedestre', 'excursionismo pedestre com mochila', 'liderança campestre', 'mapa e bússola / orientação'
    ].includes(esp.nome.toLowerCase())
  },
  {
    codigo: 'ME-005',
    nome: 'Mestrado em Ciência e Tecnologia',
    area: 'Atividades Profissionais',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades de computação, tecnologia, ciências exatas e engenharia.',
    filtro: (esp) => [
      'computação 1', 'computação 2', 'computação 3', 'computação 4', 'computação 5',
      'desenvolvimento de software', 'internet', 'internet - avançado', 'web design',
      'energias renováveis', 'astronomia', 'astronomia - avançado', 'torno mecânico',
      'eletricidade', 'eletrônica', 'física', 'química', 'óptica', 'robótica',
      'manutenção de computadores', 'redes de computadores', 'informática programável',
      'habilidades em matemática i', 'habilidades em matemática ii', 'habilidades em matemática iii', 'habilidades em matemática iv'
    ].includes(esp.nome.toLowerCase())
  },
  {
    codigo: 'ME-006',
    nome: 'Mestrado em Ensinos Bíblicos',
    area: 'Ensinos Bíblicos',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades de doutrinas bíblicas e estudo das Escrituras.',
    filtro: (esp) => esp.area_nome === 'Ensinos Bíblicos'
  },
  {
    codigo: 'ME-011',
    nome: 'Mestrado em Saúde',
    area: 'Ciência e Saúde',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades oficiais da grade de Saúde da DSA.',
    filtro: (esp) => [
      'higiene oral', 'higiene oral avançado',
      'primeiros socorros básico', 'primeiros socorros intermediário', 'primeiros socorros avançado',
      'resgate básico', 'zoonoses',
      'alerta vermelho', 'enfermagem caseira', 'reanimação cardiopulmonar (rcp)',
      'saúde e cura', 'ossos, músculos e articulações', 'sangue e defesas do corpo',
      'coração e circulação', 'digestão', 'hereditariedade', 'cérebro e comportamento',
      'prevenção de doenças tropicais', 'doação de sangue', 'saúde mental', 'nutrição'
    ].includes(esp.nome.toLowerCase())
  },
  {
    codigo: 'ME-007',
    nome: 'Mestrado em Artes e Habilidades Manuais',
    area: 'Artes e Habilidades Manuais',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades oficiais de artesanato e habilidades manuais.',
    filtro: (esp) => [
      'automodelismo', 'cerâmica', 'cestaria', 'crochê', 'desenho e pintura',
      'escultura', 'fotografia', 'lettering', 'nós e amarras', 'nós e amarras - avançado',
      'origami', 'origami - avançado', 'pintura em tecido', 'pintura em vidro',
      'trabalhos em couro', 'trabalhos em feltro', 'trabalhos em madeira', 'tricô', 'e.v.a.', 'biscuit'
    ].includes(esp.nome.toLowerCase())
  },
  {
    codigo: 'ME-008',
    nome: 'Mestrado em Atividades Agrícolas',
    area: 'Atividades Agrícolas',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades da área de Atividades Agrícolas.',
    filtro: (esp) => esp.area_nome === 'Atividades Agrícolas'
  },
  {
    codigo: 'ME-009',
    nome: 'Mestrado em Testemunho e Missão',
    area: 'Atividades Missionárias',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades da área de Atividades Missionárias.',
    filtro: (esp) => esp.area_nome === 'Atividades Missionárias'
  },
  {
    codigo: 'ME-010',
    nome: 'Mestrado em ADRA',
    area: 'ADRA',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades humanitárias da ADRA.',
    filtro: (esp) => esp.area_nome === 'ADRA'
  },
  {
    codigo: 'ME-012',
    nome: 'Mestrado em Habilidades Domésticas',
    area: 'Atividades Domésticas',
    requisito_qtd: 7,
    descricao: 'Concluir 7 especialidades da área de Atividades Domésticas.',
    filtro: (esp) => esp.area_nome === 'Atividades Domésticas'
  }
];

let _emblemasCache = null;

function normalizarNomeEmblema(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*-\s*/g, ' ')
    .replace(/[(),./]/g, ' ')
    .replace(/\biv\b/g, '4')
    .replace(/\biii\b/g, '3')
    .replace(/\bii\b/g, '2')
    .replace(/\bi\b/g, '1')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEmblemasCache() {
  if (_emblemasCache) return _emblemasCache;
  const byCode = new Map();
  const byName = new Map();
  const dir = path.resolve(__dirname, '..', 'assets', 'emblemas');
  try {
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const ext = path.extname(file).toLowerCase();
        if (!['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext)) continue;
        const code = path.basename(file, ext).toUpperCase();
        byCode.set(code, `/assets/emblemas/${file}`);
      }
    }
  } catch (e) {
    // Fallback silencioso caso diretório não exista
  }

  for (const item of buildCatalogoCompleto()) {
    const code = String(item.codigo_dsa || '').trim().toUpperCase();
    const url = byCode.get(code);
    if (url && item.nome) {
      byName.set(normalizarNomeEmblema(item.nome), url);
    }
  }

  _emblemasCache = { byCode, byName };
  return _emblemasCache;
}

function resolverEmblemaUrl(codigoDsa, nome) {
  const { byCode, byName } = getEmblemasCache();
  if (codigoDsa) {
    const codeClean = String(codigoDsa).trim().toUpperCase();
    if (byCode.has(codeClean)) return byCode.get(codeClean);
  }
  if (nome) {
    const norm = normalizarNomeEmblema(nome);
    if (byName.has(norm)) return byName.get(norm);
  }
  return null;
}

module.exports = {
  catalogoAreas,
  buildCatalogoCompleto,
  definicoesMestrados,
  resolverEmblemaUrl
};
