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

/**
 * Todos os ícones, por assunto, na ordem em que aparecem para escolher: [assunto, [[id, nome, palavras], ...]].
 * São fileiras de 8. As palavras servem para o app escolher pelo nome da categoria e para a busca: no
 * singular e sem acento (o plural com "s" ou "es" também vale).
 */
export const ICONES = [
  ['Casa', [
    ['casa', 'Casa', 'casa|moradia|lar|apartamento|apto'],
    ['predio', 'Condomínio', 'condominio|predio'],
    ['chaves', 'Aluguel', 'aluguel|aluguei|imobiliaria|caucao'],
    ['luz', 'Luz', 'luz|energia|eletricidade|lampada'],
    ['gota', 'Água', 'agua|esgoto|saneamento'],
    ['fogo', 'Gás', 'gas|botijao|aquecedor'],
    ['wifi', 'Internet', 'internet|wi-?fi|banda larga|fibra|roteador'],
    ['fone', 'Telefone', 'telefone|celular|telefonia|recarga'],
    ['tv', 'Televisão', 'tv|televisao|televisoe|tv a cabo'],
    ['sofa', 'Móveis', 'movel|movei|decoracao|sofa|cadeira|estante|poltrona'],
    ['cama', 'Cama e banho', 'cama|colchao|quarto|enxoval|lencol|lencoi|travesseiro|toalha'],
    ['geladeira', 'Eletrodomésticos', 'eletrodomestico|geladeira|fogao|micro-?ondas'],
    ['maquina', 'Lavanderia', 'lavanderia|maquina de lavar|passadeira'],
    ['vassoura', 'Limpeza', 'limpeza|faxina|faxineira|faxineiro|diarista|vassoura'],
    ['chave', 'Conserto', 'conserto|manutencao|ferramenta|reparo|mecanico|oficina|encanador|eletricista|assistencia tecnica'],
    ['rolo', 'Reforma', 'reforma|obra|pintura|pintor|pedreiro|construcao|tinta'],
  ]],
  ['Comida e bebida', [
    ['mercado', 'Mercado', 'super ?mercado|mercado|mercearia|atacado|atacadao|compra do mes|compras do mes'],
    ['talher', 'Comida', 'restaurante|comida|almoco|jantar|janta|refeicao|refeicoe|delivery|ifood|alimentacao|marmita'],
    ['cafe', 'Café', 'cafe|cafeteria|cafezinho'],
    ['fruta', 'Frutas', 'fruta|feira|hortifruti|sacolao|quitanda'],
    ['legume', 'Verduras', 'verdura|legume|salada|organico'],
    ['pao', 'Padaria', 'padaria|pao|pae|confeitaria'],
    ['carne', 'Açougue', 'acougue|carne|churrasco|churrascaria|frango'],
    ['peixe', 'Peixe', 'peixe|peixaria|sushi|aquario|pescaria|pesca'],
    ['pizza', 'Pizza', 'pizza|pizzaria'],
    ['lanche', 'Lanche', 'lanche|lanchonete|hamburguer|hamburgueria|fast ?food|salgado|pastel'],
    ['bolo', 'Aniversário', 'bolo|aniversario'],
    ['sorvete', 'Sorvete', 'sorvete|sorveteria|acai|picole'],
    ['doce', 'Doces', 'doce|bala|chocolate|guloseima|sobremesa'],
    ['cerveja', 'Bar', 'bar|cerveja|chopp?|chope|boteco|cervejaria|balada'],
    ['taca', 'Vinho', 'vinho|adega|drink|drinque|espumante'],
    ['copo', 'Bebidas', 'bebida|suco|refrigerante'],
  ]],
  ['Transporte', [
    ['carro', 'Carro', 'carro|uber|taxi|99|veiculo|automovel|automovei|lava ?jato|pneu'],
    ['bomba', 'Combustível', 'combustivel|combustivei|gasolina|etanol|alcool|diesel|posto'],
    ['onibus', 'Ônibus', 'onibus|transporte|bilhete|conducao|van'],
    ['trem', 'Metrô', 'metro|trem|tren|vlt'],
    ['moto', 'Moto', 'moto|motocicleta|scooter|capacete'],
    ['bicicleta', 'Bicicleta', 'bicicleta|bike|ciclismo|patinete'],
    ['estrada', 'Pedágio', 'pedagio|estrada|rodovia'],
    ['vaga', 'Estacionamento', 'estacionamento|vaga|garagem|garagen|zona azul'],
  ]],
  ['Viagem e lazer', [
    ['mala', 'Viagem', 'viagem|viagen|hotel|hotei|feria|hospedagem|turismo|airbnb|pousada'],
    ['aviao', 'Avião', 'aviao|avioe|voo|passagem|passagen|aereo|aerea|milha'],
    ['mundo', 'Exterior', 'exterior|mundo|intercambio|internacional|internacionai|passaporte|visto'],
    ['praia', 'Praia', 'praia|piscina|verao|litoral|cruzeiro'],
    ['montanha', 'Natureza', 'natureza|trilha|montanha|sitio|chacara|fazenda'],
    ['barraca', 'Acampamento', 'acampamento|camping|barraca'],
    ['camera', 'Fotos', 'foto|fotografia|fotografo|camera|filmagem'],
    ['ingresso', 'Lazer', 'lazer|show|diversao|passeio|teatro|evento|hobby|hobbie|parque|ingresso|museu|circo'],
    ['cinema', 'Cinema', 'cinema|filme|serie'],
    ['controle', 'Jogos', 'jogo|game|gamer|video ?game|playstation|xbox|nintendo'],
    ['nota', 'Música', 'musica|instrumento|violao|guitarra|piano'],
    ['ouvido', 'Som', 'som|audio|podcast|fone de ouvido|headset'],
    ['arte', 'Arte', 'arte|artesanato|desenho|croche|trico|costura|atelie|ceramica'],
    ['festa', 'Festa', 'festa|comemoracao|confraternizacao|carnaval|balao'],
    ['bola', 'Futebol', 'futebol|esporte|bola|quadra|volei|basquete|campeonato'],
    ['peso', 'Academia', 'academia|treino|gym|crossfit|pilates|natacao|yoga|ioga|musculacao|personal|luta|boxe|danca|artes marciais|suplemento'],
  ]],
  ['Saúde e beleza', [
    ['saude', 'Saúde', 'saude|terapia|psicologo|psicologa|consulta|convenio|fisioterapia|nutricionista'],
    ['remedio', 'Farmácia', 'farmacia|remedio|drogaria|medicamento|vitamina'],
    ['hospital', 'Médico', 'medico|medica|hospital|hospitai|exame|clinica|cirurgia|vacina|laboratorio'],
    ['dente', 'Dentista', 'dentista|dente|odonto|odontologico|ortodontista'],
    ['oculos', 'Óculos', 'oculo|otica|optica|lente|oftalmo|oftalmologista'],
    ['tesoura', 'Beleza', 'beleza|cabelo|cabeleireiro|cabeleireira|salao|barba|barbeiro|barbearia|estetica|depilacao|sobrancelha'],
    ['esmalte', 'Unhas', 'unha|manicure|pedicure|esmalte|podologo|podologa'],
    ['perfume', 'Perfume', 'perfume|perfumaria|cosmetico|maquiagem|higiene|skin ?care|cuidados pessoais'],
  ]],
  ['Família e bichos', [
    ['pessoa', 'Pessoal', 'pessoal|pessoai|particular'],
    ['familia', 'Família', 'familia|familiar|pai|mae|esposa|esposo|marido|namorada|namorado|irmao|irma'],
    ['bebe', 'Filhos', 'filho|filha|bebe|crianca|fralda|creche|baba|infantil'],
    ['pipa', 'Brinquedos', 'brinquedo|pipa'],
    ['presente', 'Presente', 'presente|natal|lembranca|lembrancinha|amigo secreto'],
    ['alianca', 'Casamento', 'casamento|noivado|noiva|noivo|alianca|lua de mel'],
    ['pata', 'Bichos', 'pet|pet ?shop|cachorro|cachorra|gato|gata|cao|cae|bicho|animal|animai|veterinario|veterinaria|banho e tosa|tosa'],
    ['osso', 'Ração', 'racao|racoe|petisco|osso'],
  ]],
  ['Compras', [
    ['sacola', 'Compras', 'compra|shopping|loja|sacola'],
    ['roupa', 'Roupa', 'roupa|vestuario|moda|vestido|camisa|camiseta|calca'],
    ['sapato', 'Calçados', 'calcado|sapato|tenis|sandalia|chinelo|bota'],
    ['bone', 'Acessórios', 'acessorio|bone|chapeu|bolsa|cinto|gravata'],
    ['joia', 'Joias', 'joia|joalheria|semijoia|bijuteria|brinco|colar'],
    ['relogio', 'Relógio', 'relogio|smart ?watch|relojoaria'],
    ['caixa', 'Encomendas', 'encomenda|entrega|frete|pacote|mudanca|mercado livre|compras online|compra online'],
    ['tela', 'Eletrônicos', 'eletronico|computador|notebook|informatica|tecnologia|software|tablet|monitor'],
  ]],
  ['Estudo e trabalho', [
    ['livro', 'Estudo', 'educacao|estudo|curso|livro|leitura|concurso|apostila|revista'],
    ['formatura', 'Faculdade', 'faculdade|universidade|formatura|graduacao|pos-? ?graduacao|mestrado|doutorado|mba'],
    ['lapis', 'Material escolar', 'material escolar|materiais escolares|papelaria|caderno|lapis'],
    ['mochila', 'Escola', 'escola|colegio|escolar|mochila|cursinho|uniforme'],
    ['conversa', 'Idiomas', 'idioma|ingles|espanhol|frances|lingua'],
    ['maleta', 'Trabalho', 'trabalho|escritorio|profissional|profissionai|empresa|negocio|mei'],
    ['calculadora', 'Contador', 'contador|contadora|contabilidade|calculadora'],
    ['carta', 'Correio', 'correio|carta|sedex|postagem'],
  ]],
  ['Dinheiro e contas', [
    ['banco', 'Impostos', 'imposto|taxa|tarifa|juro|banco|iptu|ipva|multa|anuidade|iof|tributo|licenciamento|emprestimo|financiamento|consorcio'],
    ['conta', 'Contas', 'conta|boleto|fatura|recibo|documento|cartorio|certidao'],
    ['cartao', 'Cartão', 'cartao|cartoe|credito'],
    ['dinheiro', 'Dinheiro', 'dinheiro|mesada|saque|troco|salario'],
    ['cofrinho', 'Poupança', 'poupanca|reserva|cofrinho|caixinha|economia'],
    ['grafico', 'Investimentos', 'investimento|aplicacao|aplicacoe|acoe|bolsa de valores|fundo|cripto|bitcoin|tesouro|previdencia'],
    ['escudo', 'Seguro', 'seguro|protecao|seguranca|alarme|vigilancia'],
    ['repete', 'Assinatura', 'assinatura|streaming|netflix|spotify'],
  ]],
  ['Outros', [
    ['planta', 'Plantas', 'planta|jardim|jardin|jardinagem|jardineiro|flor|floricultura|horta'],
    ['doacao', 'Doação', 'doacao|doacoe|caridade|ajuda|solidariedade|vaquinha'],
    ['igreja', 'Igreja', 'igreja|dizimo|religiao|templo|missa'],
    ['estrela', 'Desejos', 'desejo|sonho|especial|especiai|mimo|luxo'],
    ['sorte', 'Loteria', 'loteria|aposta|sorte|rifa|bolao|mega-? ?sena|sorteio'],
    ['guardachuva', 'Imprevistos', 'imprevisto|emergencia|urgencia|reserva de emergencia|guarda-? ?chuva'],
    ['etiqueta', 'Etiqueta', 'etiqueta|preco|promocao|promocoe'],
    ['outros', 'Outros', 'outro|outra|diverso|geral|extra|variado'],
  ]],
];

const TODOS = ICONES.flatMap(([, l]) => l).map(([id, nome, palavras]) => ({
  id, nome, palavras: palavras.split('|').map((p) => p.replace(/.\?/g, '')),
  re: new RegExp('(?<![a-z0-9])(?:' + palavras + ')(?:s|es)?(?![a-z0-9])'),
}));

export const nomeDoIcone = (id) => (TODOS.find((x) => x.id === id) || { nome: 'Etiqueta' }).nome;

// Assuntos vagos, que só valem quando nenhum outro combina ("Contas da casa" é casa)
const VAGOS = new Set(['sacola', 'pessoa', 'conta', 'cartao', 'dinheiro', 'estrela', 'outros', 'etiqueta']);

/** Ícone pelo nome: vale a pista que aparece primeiro ("Seguro do carro" é seguro) e, empatando, a mais comprida */
export function iconePeloNome(nome) {
  if (Object.hasOwn(PADRAO, nome)) return PADRAO[nome];
  const n = norm(nome);
  const pistas = TODOS.map(({ id, re }) => ({ id, m: re.exec(n), vago: VAGOS.has(id) })).filter((x) => x.m);
  pistas.sort((a, b) => a.vago - b.vago || a.m.index - b.m.index || b.m[0].length - a.m[0].length);
  return pistas.length ? pistas[0].id : ICONE_SEM_PISTA;
}

/** A busca de quem escolhe: ids dos ícones em que o nome ou uma das palavras começa com o texto */
export function procurarIcones(texto) {
  const q = norm(texto);
  const junto = q.replace(/[ -]/g, '');
  if (!junto) return TODOS.map((x) => x.id);
  const l = TODOS.filter((x) => [norm(x.nome), ...x.palavras].some((p) => p.replace(/[ -]/g, '').startsWith(junto) || p.includes(' ' + q))).map((x) => x.id);
  const certo = iconePeloNome(texto); // "cachorros", "farmácia do bairro"
  return certo === ICONE_SEM_PISTA ? l : [certo, ...l.filter((id) => id !== certo)];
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
