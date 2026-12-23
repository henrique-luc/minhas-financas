// Ícone de cada categoria. As que já vêm no app têm o seu; as criadas pela pessoa ganham
// um pelo nome, e em Ajustes dá para trocar.
//
// S.icones = { 'Categoria': 'pata' }  só as que a pessoa trocou à mão. As outras saem do
//   nome na hora, então não ocupam os dados e melhoram sozinhas. Desenhos: src/ui/IconeCategoria.jsx.

import { S } from './store.js';
import { norm } from './util.js';

const PADRAO = {
  Moradia: 'casa', Supermercado: 'mercado', 'Combustível': 'bomba', 'Restaurantes / Bares': 'talher', Assinaturas: 'repete',
  Luz: 'luz', 'Água': 'gota', Internet: 'wifi', Telefone: 'fone', Seguro: 'escudo', 'Saúde': 'saude', 'Educação': 'livro',
  Lazer: 'ingresso', Viagem: 'mala', Presentes: 'presente', Roupas: 'roupa', Outros: 'outros',
};

/** Quando nada no nome dá uma pista */
export const ICONE_SEM_PISTA = 'etiqueta';

// Palavras no singular e sem acento (o plural com "s" ou "es" também vale).
const PISTAS = Object.entries({
  casa: 'casa|moradia|aluguel|condominio|apartamento|apto|lar|gas',
  mercado: 'super ?mercado|mercado|feira|hortifruti|sacolao|acougue|compra',
  bomba: 'combustivel|combustivei|gasolina|etanol|diesel|posto',
  cafe: 'cafe|cafeteria|cafezinho',
  talher: 'restaurante|bar|comida|almoco|jantar|lanche|lanchonete|ifood|pizza|pizzaria|hamburguer|refeicao|refeico|delivery|padaria|alimentacao|cerveja',
  repete: 'assinatura|streaming|netflix|spotify',
  luz: 'luz|energia|eletricidade',
  gota: 'agua|esgoto|saneamento',
  wifi: 'internet|wi-?fi|banda larga',
  fone: 'telefone|celular|telefonia|recarga',
  escudo: 'seguro|protecao',
  saude: 'saude|farmacia|remedio|medico|dentista|odonto|hospital|exame|terapia|psicologo|psicologa|consulta',
  livro: 'educacao|escola|faculdade|curso|estudo|livro|material escolar|colegio|universidade|idioma|ingles',
  ingresso: 'lazer|cinema|show|festa|diversao|passeio|jogo|teatro|evento|hobby|hobbie|parque',
  mala: 'viagem|viagen|hotel|passagem|passagen|feria|hospedagem|turismo|airbnb|aviao|voo',
  presente: 'presente|aniversario|natal',
  roupa: 'roupa|vestuario|calcado|sapato|tenis|moda',
  onibus: 'onibus|metro|trem|transporte|bilhete',
  carro: 'carro|uber|taxi|99|moto|estacionamento|pedagio|veiculo|automovel',
  pata: 'pet|cachorro|cachorra|gato|gata|cao|cae|bicho|animal|animai|veterinario|veterinaria|racao',
  bebe: 'filho|filha|bebe|crianca|fralda|creche',
  tesoura: 'beleza|cabelo|salao|barbeiro|barbearia|manicure|unha|estetica|cosmetico|maquiagem|perfume',
  peso: 'academia|esporte|treino|gym|crossfit|pilates|natacao|futebol|yoga',
  chave: 'conserto|manutencao|reforma|ferramenta|obra|reparo|mecanico|oficina',
  banco: 'imposto|taxa|tarifa|juro|banco|iptu|ipva|multa|anuidade|iof',
  nota: 'musica|instrumento|violao',
  tela: 'eletronico|computador|notebook|informatica|tecnologia|video ?game|game',
  sofa: 'movel|movei|decoracao|eletrodomestico|sofa',
  outros: 'outro|outra|diverso|geral|extra',
}).map(([id, palavras]) => [id, new RegExp('(?<![a-z0-9])(?:' + palavras + ')(?:s|es)?(?![a-z0-9])')]);

/** Ícone pelo nome: vale a pista que aparece primeiro ("Seguro do carro" é seguro) */
export function iconePeloNome(nome) {
  if (Object.hasOwn(PADRAO, nome)) return PADRAO[nome];
  const n = norm(nome);
  let melhor = ICONE_SEM_PISTA;
  let onde = Infinity;
  PISTAS.forEach(([id, re]) => {
    const i = n.search(re);
    if (i >= 0 && i < onde) [melhor, onde] = [id, i];
  });
  return melhor;
}

/** O ícone que vale para a categoria */
export function iconeDe(c) {
  const meus = S.icones || {};
  return Object.hasOwn(meus, c) ? meus[c] : iconePeloNome(c || '');
}

/** Troca o ícone. Se for o mesmo que sairia do nome, não guarda nada. */
export function definirIcone(c, id) {
  if (id && id !== iconePeloNome(c)) S.icones = { ...S.icones, [c]: id };
  else if (S.icones) delete S.icones[c];
}
