/**
 * The city paper. `{}` is where the name goes, and nothing around it may assume
 * whether that is a man or a woman. No blood and nobody hurt: people here only
 * leave the scene, the sillier the better.
 *
 * Imports nothing, so the client can read the clock of the morning from here.
 */

/** Milliseconds into the morning. The same whatever the night did. */
export const DAWN = {
  /** The sun is up and the paper starts to fall. */
  paperAt: 2200,
  /** It lands folded. */
  landAt: 3100,
  /** It opens, and only now does any browser know what it says. */
  revealAt: 4600,
  rumorAt: 7000,
  end: 15000,
} as const;

/** Nobody can close the night before this, however fast the table chooses. */
export const NIGHT = { least: 12_000, end: 30_000, grace: 3000 } as const;

export const LOST_LINES: readonly string[] = [
  "{} entrou num ônibus com um pinguim e não deu tchau",
  "{} foi comprar pão e desceu em outro estado",
  "{} fugiu com o circo, e o circo pediu para devolver",
  "{} virou estátua na praça e gostou do emprego",
  "{} seguiu um caminhão de gás pela musiquinha",
  "{} entrou na fila errada e chegou até o fim",
  "{} aceitou carona de uma capivara sem carteira",
  "{} foi buscar sinal de celular e continua subindo o morro",
  "{} saiu para passear com o cachorro, e o cachorro voltou só",
  "{} trocou a cidade por uma rede e dois coqueiros",
  "{} se escondeu tão bem que ganhou a brincadeira",
  "{} entrou no elevador e apertou todos os botões",
  "{} foi ver se a grama do vizinho era mais verde e ficou",
  "{} pegou o barquinho do pedalinho e já passou da represa",
  "{} saiu atrás de um chapéu ao vento",
  "{} foi provar um sofá na loja e dormiu até hoje",
  "{} embarcou num trenzinho da alegria sem ponto final",
  "{} perguntou o caminho a um papagaio e acreditou",
  "{} subiu num balão para ver a vista e a vista era boa",
  "{} foi devolver um livro com doze anos de atraso",
  "{} comprou um carrinho de pipoca e foi atrás da sessão",
  "{} foi morar no farol com três gaivotas",
  "{} topou um karaokê que ainda não acabou",
  "{} saiu para trocar uma lâmpada e trocou de cidade",
  "{} pegou o guarda-chuva errado e está devolvendo a pé",
  "{} caiu no sono no cinema e mora na sessão das dez",
  "{} foi dar uma voltinha na roda-gigante e perdeu a conta",
  "{} seguiu o cheiro de bolo até a cidade vizinha",
  "{} entrou numa liquidação e ainda não achou a saída",
  "{} foi pescar e o peixe tinha conversa boa",
  "{} ganhou uma viagem num sorteio que ninguém fez",
  "{} fez as malas e esqueceu de contar para a mesa",
  "{} foi ensinar xadrez aos pombos da rodoviária",
  "{} aceitou ser espantalho por uma safra",
  "{} entrou no porta-malas para medir e aprovou o espaço",
  "{} saiu de patinete e a ladeira era comprida",
  "{} foi regar a horta e a abóbora cresceu na frente da porta",
  "{} abriu uma pousada para vaga-lumes",
  "{} confundiu o último trem com o primeiro",
  "{} partiu em busca do outro pé da meia",
  "{} foi estacionar e continua procurando vaga",
  "{} virou a esquina e a esquina virou junto",
  "{} foi contar carneirinhos e entrou para o rebanho",
  "{} entrou numa excursão de aposentados e lidera o coral",
  "{} saiu para esticar as pernas e elas foram longe",
  "{} ficou de guardar segredo e se guardou junto",
  "{} foi ver o mar, que ficava a nove horas daqui",
  "{} se inscreveu numa maratona achando que era de séries",
  "{} abraçou um coqueiro e não quer descer",
  "{} foi buscar o troco e voltou para 1990",
  "{} aceitou um convite escrito num guardanapo",
  "{} montou num jegue que tinha hora marcada",
  "{} foi alugar uma fantasia de urso e assumiu o papel",
  "{} se perdeu no labirinto de milho com um sanduíche",
  "{} trocou de lugar com um manequim e a loja não notou",
  "{} foi provar que sabia o atalho",
  "{} saiu numa kombi que só vira para a esquerda",
  "{} foi atender a porta e era uma banda marcial",
  "{} entrou no museu e hoje tem plaquinha",
  "{} trocou a chave de casa por um mapa do tesouro",
  "{} foi alimentar os patos e entrou para o bando",
  "{} saiu para ver um eclipse marcado para o ano que vem",
  "{} achou uma porta atrás do armário e foi ver",
  "{} pediu um café para viagem e levou a sério",
  "{} entrou na porta giratória do banco e pegou o ritmo",
  "{} tomou o bonde andando, e o bonde agradeceu a companhia",
  "{} foi estudar a língua dos golfinhos em outra praia",
  "{} deixou um bilhete dizendo apenas: volto já, mais ou menos",
  "{} saiu de pijama atrás do caminhão de sorvete",
  "{} arrumou emprego de sombra num desfile",
  "{} entrou no provador e saiu em outra loja",
  "{} foi afinar o piano do navio, que zarpou",
  "{} ganhou no bingo uma fazenda de minhocas",
  "{} saiu para comprar fita adesiva e grudou na conversa",
  "{} aceitou o desafio de achar a tampa do pote",
  "{} foi soltar pipa e a pipa tinha outros planos",
  "{} pegou carona com um carro alegórico",
  "{} está dando a volta ao mundo de chinelo",
  "{} foi perguntar as horas ao relógio da torre, lá em cima",
  "{} entrou num táxi e disse: siga aquele pinguim",
  "{} foi escolher um melão e continua batendo de leve em cada um",
  "{} sumiu dentro da própria mochila",
  "{} trocou o travesseiro por uma nuvem, segundo o recibo",
  "{} foi dublar um filme mudo no interior",
  "{} se ofereceu para segurar a porta e segura até agora",
  "{} foi caçar o fim do arco-íris com uma sacola de feira",
  "{} entrou na dança e a quadrilha seguiu viagem",
  "{} virou lenda em duas cidades vizinhas",
  "{} foi pedir açúcar à vizinha e abriram uma doceria",
  "{} saiu à francesa num barco de papel",
];

export const CALM_LINES: readonly string[] = [
  "Galo canta na hora certa e recebe elogios",
  "Padaria informa: sobrou pão, faltou manteiga",
  "Gato do telhado nega tudo",
  "Coreto da praça ganha segunda demão de tinta",
  "Vizinho devolve furadeira emprestada em 2009",
  "Semáforo da rua principal completa três dias verde",
  "Concurso de assobio termina empatado",
  "Pombo é eleito funcionário do mês na rodoviária",
  "Moradores dormem bem e estranham",
  "Relógio da torre acerta as horas duas vezes ao dia",
  "Achado guarda-chuva, dono jura que não chovia",
  "Caramelo da praça dá entrevista e não diz nada",
  "Previsão do tempo: sol, com chance de fofoca",
  "Banda ensaia a noite toda a mesma música",
  "Chinelo perdido reencontra o par após oito meses",
  "Fila do pastel anda e ninguém sabe o que fazer",
  "Prefeitura inaugura banco para sentar e pensar na vida",
  "Tampa do pote segue desaparecida",
  "Festa junina começa a ser planejada com atraso habitual",
  "Vaca atravessa a avenida pela faixa",
  "Barulho no sótão era o próprio sótão",
  "Bolo da vizinha cresce e exige quarto próprio",
];

export const RUMOR_LINES: readonly string[] = [
  "Dizem por aí que {} anda com cara de quem sabe",
  "A janela de {} ficou acesa até tarde, contam as más línguas",
  "Na padaria só se fala de {}",
  "{} disse que estava dormindo. O travesseiro não confirma",
  "O papagaio da esquina repetiu a noite toda: {}, {}",
  "Fontes que pediram silêncio falaram alto: {}",
  "{} cumprimentou todo mundo hoje. Suspeito",
  "Pesquisa da feira aponta: o povo está de olho em {}",
  "O sapato de {} amanheceu com barro, diz quem viu",
  "Vizinhos notaram {} regando plantas de plástico",
  "Perguntaram por {} e a rua inteira pigarreou",
  "O nome de {} apareceu escrito no vidro embaçado do ônibus",
  "Até o gato atravessou a rua ao ver {}",
  "{} comprou lanterna, corda e um bolo. O bolo ninguém explica",
  "A fila do banco chegou a um consenso: {}",
  "{} riu antes do fim da piada. A cidade reparou",
];

/** One the city has not printed yet, or any when they ran out. */
export function freshLine(lines: readonly string[], printed: readonly string[], random: () => number): string {
  const left = lines.filter((line) => !printed.includes(line));
  const pool = left.length > 0 ? left : lines;
  return pool[Math.floor(random() * pool.length)]!;
}
