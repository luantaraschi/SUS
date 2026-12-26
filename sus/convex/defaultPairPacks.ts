/**
 * Sister words: close enough for the same clue to fit both, different enough
 * for a careful table to notice. Which side the table gets is drawn each round.
 *
 * Editorial rule: the first clues anybody would think of fit both sides, and a
 * few clues later one shows up that only fits one. No synonyms, no word inside
 * its sister, nothing a ten year old or a grandmother would have to ask about.
 */
export type PairSide = { word: string; aliases?: string[] };
export type PairPackDefinition = {
  key: string;
  title: string;
  icon: string;
  items: { a: PairSide; b: PairSide }[];
};

/** A word, or [word, ...aliases] a right guess may use. */
type SideEntry = string | readonly [string, ...string[]];
const side = (entry: SideEntry): PairSide => {
  if (typeof entry === "string") return { word: entry };
  const [word, ...aliases] = entry;
  return { word, aliases };
};
const pairs = (entries: readonly (readonly [SideEntry, SideEntry])[]) =>
  entries.map(([a, b]) => ({ a: side(a), b: side(b) }));

export const DEFAULT_PAIR_PACKS: PairPackDefinition[] = [
  {
    key: "classico",
    title: "Clássicas",
    icon: "star",
    items: pairs([
      // Fun and games
      ["Praia", "Piscina"],
      ["Circo", "Teatro"],
      ["Natal", "Páscoa"],
      ["Violão", "Guitarra"],
      ["Piano", "Violino"],
      ["Futebol", ["Basquete", "Basquetebol"]],
      [["Vôlei", "Voleibol"], ["Handebol", "Handball"]],
      ["Natação", ["Surfe", "Surf"]],
      ["Skate", "Patins"],
      ["Judô", "Caratê"],
      ["Xadrez", "Damas"],
      ["Dominó", ["Baralho", "Cartas"]],
      ["Quebra-cabeça", "Cubo mágico"],
      [["Pipa", "Papagaio", "Pandorga"], ["Balão", "Bexiga"]],
      ["Boneca", ["Ursinho de pelúcia", "Ursinho", "Urso de pelúcia", "Bicho de pelúcia", "Pelúcia"]],
      [["Esconde-esconde", "Pique-esconde"], ["Pega-pega", "Pique-pega"]],
      ["Amarelinha", ["Pular corda", "Corda"]],
      [["Escorregador", "Escorrega"], "Balanço"],

      // Getting around
      [["Ônibus", "Busão", "Buzão"], "Metrô"],
      [["Bicicleta", "Bike"], ["Moto", "Motocicleta"]],
      ["Avião", "Helicóptero"],
      ["Navio", "Submarino"],
      ["Trem", "Caminhão"],
      ["Trator", ["Tanque de guerra", "Tanque"]],
      ["Ambulância", ["Carro de polícia", "Viatura"]],
      ["Foguete", ["Disco voador", "Óvni"]],

      // Animals
      [["Cachorro", "Cão"], "Gato"],
      ["Coelho", "Hamster"],
      ["Leão", "Tigre"],
      ["Elefante", "Girafa"],
      ["Urso", "Gorila"],
      ["Cavalo", ["Jumento", "Jegue", "Burro"]],
      ["Vaca", "Ovelha"],
      ["Galinha", "Pato"],
      ["Arara", "Tucano"],
      ["Coruja", "Morcego"],
      [["Cobra", "Serpente"], ["Jacaré", "Crocodilo"]],
      ["Golfinho", "Tubarão"],
      [["Sapo", "Rã"], ["Tartaruga", "Jabuti"]],
      ["Abelha", ["Marimbondo", "Vespa"]],
      ["Barata", "Aranha"],

      // Sky, weather and nature
      ["Sol", "Lua"],
      ["Chuva", "Neve"],
      [["Raio", "Relâmpago"], ["Fogos de artifício", "Fogos", "Queima de fogos"]],
      ["Vulcão", "Terremoto"],
      ["Rosa", "Girassol"],
      ["Ouro", "Diamante"],

      // Make-believe
      ["Vampiro", "Lobisomem"],
      [["Fantasma", "Assombração"], "Zumbi"],
      [["Bruxa", "Feiticeira"], "Fada"],
      ["Dragão", "Dinossauro"],
      ["Sereia", "Unicórnio"],
      ["Princesa", "Rainha"],
      ["Pirata", ["Caubói", "Cowboy"]],
      ["Robô", ["Alienígena", "Alien", "Extraterrestre", "ET"]],
    ]),
  },
  {
    key: "comida",
    title: "Comes e bebes",
    icon: "utensils",
    items: pairs([
      // On the plate
      ["Pizza", "Lasanha"],
      ["Feijoada", "Churrasco"],
      ["Arroz", ["Macarrão", "Espaguete"]],
      ["Feijão", "Lentilha"],
      [["Estrogonofe", "Strogonoff"], ["Parmegiana", "Bife à parmegiana", "Filé à parmegiana", "Frango à parmegiana"]],
      ["Sushi", "Yakisoba"],
      ["Acarajé", "Moqueca"],
      ["Salada", "Sopa"],
      [["Ovo frito", "Ovo estrelado"], "Omelete"],
      [["Frango assado", "Frango"], ["Peru de Natal", "Peru"]],
      ["Linguiça", "Salsicha"],
      ["Bacon", "Torresmo"],
      ["Camarão", ["Caranguejo", "Siri"]],
      ["Farofa", "Maionese"],
      ["Cuscuz", ["Polenta", "Angu"]],

      // Snacks and bakery
      ["Coxinha", "Pastel"],
      [["Esfiha", "Esfirra"], ["Quibe", "Kibe"]],
      [["Empada", "Empadinha"], "Risole"],
      ["Hambúrguer", ["Cachorro-quente", "Hot dog", "Dogão"]],
      [["Batata frita", "Fritas"], "Pipoca"],
      ["Pão de queijo", ["Tapioca", "Beiju"]],
      [["Pão francês", "Pãozinho", "Pão de sal", "Pão"], "Croissant"],
      [["Biscoito", "Bolacha"], "Torrada"],
      ["Panqueca", ["Nhoque", "Gnocchi"]],
      ["Queijo", "Presunto"],
      ["Manteiga", "Requeijão"],

      // Sweets
      ["Brigadeiro", "Beijinho"],
      ["Bolo", "Torta"],
      ["Pudim", "Gelatina"],
      ["Mousse", "Pavê"],
      ["Sorvete", "Açaí"],
      ["Picolé", "Pirulito"],
      ["Algodão-doce", "Maçã do amor"],
      ["Chocolate", "Paçoca"],
      [["Chiclete", "Goma de mascar"], ["Bala", "Balinha"]],
      ["Mel", "Doce de leite"],
      [["Canjica", "Mungunzá"], "Arroz-doce"],

      // Fruit and vegetables
      ["Banana", "Maçã"],
      ["Laranja", "Limão"],
      ["Morango", "Acerola"],
      ["Melancia", "Abacaxi"],
      ["Manga", ["Mamão", "Papaia"]],
      ["Uva", "Jabuticaba"],
      ["Abacate", "Kiwi"],
      ["Goiaba", "Maracujá"],
      ["Tomate", "Pepino"],
      ["Cebola", "Alho"],
      ["Cenoura", "Beterraba"],
      ["Alface", "Repolho"],
      ["Brócolis", "Couve-flor"],
      [["Milho", "Milho verde"], "Ervilha"],
      [["Mandioca", "Aipim", "Macaxeira"], "Batata-doce"],
      ["Amendoim", ["Castanha", "Castanha de caju", "Castanha-do-pará"]],

      // Seasoning
      ["Sal", "Açúcar"],
      ["Pimenta", "Canela"],
      [["Ketchup", "Catchup"], "Mostarda"],

      // In the glass
      [["Café", "Cafezinho"], "Chá"],
      ["Suco", ["Refrigerante", "Refri"]],
      ["Leite", "Iogurte"],
      ["Água de coco", ["Caldo de cana", "Garapa"]],
      [["Cerveja", "Breja"], "Vinho"],
    ]),
  },
  {
    key: "lugares",
    title: "Lugares",
    icon: "castle",
    items: pairs([
      // Around town
      ["Shopping", ["Feira", "Feira livre"]],
      [["Supermercado", "Mercado"], ["Padaria", "Panificadora"]],
      ["Hospital", ["Farmácia", "Drogaria"]],
      [["Escola", "Colégio"], ["Faculdade", "Universidade"]],
      ["Biblioteca", "Livraria"],
      ["Igreja", "Cemitério"],
      ["Banco", ["Lotérica", "Casa lotérica"]],
      ["Correios", "Cartório"],
      ["Delegacia", ["Prisão", "Cadeia", "Presídio", "Penitenciária"]],
      ["Escritório", "Sala de aula"],
      ["Fábrica", ["Obra", "Construção", "Canteiro de obras"]],
      ["Praça", ["Parquinho", "Playground"]],
      [["Salão de beleza", "Salão"], "Spa"],
      ["Papelaria", "Loja de brinquedos"],
      ["Açougue", "Peixaria"],
      [["Loja de sapatos", "Loja de calçados", "Sapataria"], ["Ótica", "Óptica"]],
      ["Floricultura", "Jardim"],

      // Eating and going out
      ["Restaurante", "Lanchonete"],
      ["Pizzaria", "Churrascaria"],
      ["Sorveteria", "Cafeteria"],
      [["Bar", "Boteco", "Botequim"], ["Balada", "Boate", "Danceteria"]],
      ["Cinema", "Museu"],
      ["Aquário", ["Zoológico", "Zoo"]],
      ["Boliche", ["Pista de patinação", "Rinque de patinação", "Pista de gelo"]],
      ["Palco", "Passarela"],
      ["Parque de diversões", ["Buffet infantil", "Buffet", "Bufê infantil", "Casa de festas"]],
      ["Parque aquático", "Clube"],
      ["Labirinto", ["Casa mal-assombrada", "Casa assombrada"]],
      ["Academia", ["Quadra", "Quadra de esportes"]],
      ["Estádio", ["Ginásio", "Ginásio de esportes"]],

      // On the way
      ["Aeroporto", "Rodoviária"],
      [["Ponto de ônibus", "Parada de ônibus"], ["Estação de trem", "Estação"]],
      ["Elevador", "Escada rolante"],
      [["Posto de gasolina", "Posto"], ["Oficina mecânica", "Oficina"]],
      ["Estacionamento", "Pedágio"],
      ["Ponte", "Túnel"],
      ["Calçada", "Ciclovia"],
      ["Hotel", ["Acampamento", "Camping"]],

      // At home
      ["Casa", ["Apartamento", "Apê"]],
      ["Quarto", ["Sala", "Sala de estar"]],
      ["Cozinha", ["Lavanderia", "Área de serviço"]],
      ["Banheiro", "Vestiário"],
      [["Varanda", "Sacada"], "Quintal"],

      // Far away
      [["Fazenda", "Sítio"], ["Floresta", "Selva", "Mata"]],
      ["Montanha", ["Cachoeira", "Cascata"]],
      [["Caverna", "Gruta"], "Porão"],
      ["Deserto", "Polo Norte"],
      ["Ilha", "Oásis"],
      ["Castelo", "Pirâmide"],
      ["Cabana", "Iglu"],
      ["Marte", "Saturno"],

      // On the map
      ["Japão", "China"],
      ["França", "Itália"],
      ["Egito", "Grécia"],
      ["Portugal", "Espanha"],
      [["Estados Unidos", "EUA"], "Canadá"],
      ["Argentina", "México"],
      ["Paris", ["Nova York", "Nova Iorque", "New York"]],
    ]),
  },
  {
    key: "gente",
    title: "Gente e profissões",
    icon: "crown",
    items: pairs([
      // Uniform and duty
      ["Padre", "Juiz"],
      ["Bombeiro", "Policial"],
      ["Soldado", "Escoteiro"],
      ["Porteiro", ["Segurança", "Vigia", "Vigilante"]],
      ["Advogado", "Detetive"],
      ["Prefeito", "Presidente"],
      ["Astronauta", "Mergulhador"],
      [["Salva-vidas", "Guarda-vidas"], "Surfista"],
      ["Pescador", "Marinheiro"],

      // Care
      ["Dentista", "Barbeiro"],
      [["Médico", "Doutor"], "Enfermeiro"],
      ["Veterinário", "Pediatra"],
      [["Psicólogo", "Terapeuta"], ["Cartomante", "Vidente"]],
      ["Farmacêutico", "Cientista"],
      ["Nutricionista", ["Personal trainer", "Personal"]],
      ["Cabeleireiro", "Manicure"],
      ["Maquiador", "Tatuador"],

      // Hands on
      [["Cozinheiro", "Chef"], ["Garçom", "Garçonete"]],
      ["Padeiro", "Confeiteiro"],
      ["Pedreiro", "Pintor"],
      ["Eletricista", "Encanador"],
      ["Arquiteto", "Engenheiro"],
      ["Mecânico", "Borracheiro"],
      ["Costureira", "Sapateiro"],
      [["Fazendeiro", "Agricultor"], "Jardineiro"],
      [["Gari", "Lixeiro"], "Faxineiro"],
      ["Carteiro", ["Entregador", "Motoboy"]],
      ["Feirante", ["Camelô", "Ambulante", "Vendedor ambulante"]],
      ["Piloto", "Motorista"],
      ["Caminhoneiro", "Taxista"],
      [["Aeromoça", "Comissária de bordo", "Comissário de bordo"], "Recepcionista"],
      ["Bibliotecário", ["Diretor de escola", "Diretor"]],
      ["Professor", ["Treinador", "Técnico"]],
      ["Programador", "Secretária"],

      // Under the spotlight
      [["Ator", "Atriz"], "Cantor"],
      ["Palhaço", "Mágico"],
      [["Comediante", "Humorista"], "Apresentador"],
      ["Modelo", ["Influenciador", "Influencer", "Blogueiro"]],
      [["Jornalista", "Repórter"], "Escritor"],
      [["Radialista", "Locutor"], "Dublador"],
      ["Maestro", "DJ"],
      [["Bailarina", "Dançarina"], "Ginasta"],
      ["Goleiro", "Atacante"],
      [["Boxeador", "Pugilista"], ["Lutador de sumô", "Sumô"]],

      // Family and neighbors
      [["Mãe", "Mamãe"], ["Tia", "Titia"]],
      [["Avó", "Vovó", "Vó"], "Babá"],
      [["Irmão", "Irmã"], ["Primo", "Prima"]],
      ["Sogra", "Madrasta"],
      ["Namorado", ["Melhor amigo", "Amigo"]],
      ["Noiva", "Madrinha"],
      ["Vizinho", "Síndico"],
      [["Chefe", "Patrão"], "Cliente"],
      ["Estagiário", "Voluntário"],

      // From the storybook
      ["Rei", "Papa"],
      ["Freira", "Monge"],
      ["Samurai", "Gladiador"],
      [["Ladrão", "Bandido", "Assaltante"], ["Espião", "Agente secreto"]],
    ]),
  },
  {
    key: "casa",
    title: "Coisas de casa",
    icon: "home",
    items: pairs([
      // Kitchen
      ["Garfo", "Colher"],
      ["Faca", "Tesoura"],
      ["Prato", ["Tigela", "Cumbuca"]],
      ["Copo", "Xícara"],
      ["Frigideira", ["Assadeira", "Fôrma"]],
      ["Fogão", "Micro-ondas"],
      ["Churrasqueira", "Lareira"],
      ["Liquidificador", "Batedeira"],
      ["Cafeteira", "Chaleira"],
      ["Torradeira", "Sanduicheira"],
      [["Fósforo", "Palito de fósforo"], "Isqueiro"],
      [["Geladeira", "Refrigerador"], "Ar-condicionado"],

      // Bedroom and living room
      ["Sofá", "Cama"],
      ["Berço", "Rede"],
      ["Travesseiro", ["Cobertor", "Coberta", "Manta"]],
      ["Toalha", "Lençol"],
      ["Cortina", "Tapete"],
      ["Espelho", "Janela"],
      ["Abajur", "Lustre"],
      ["Quadro", "Porta-retrato"],
      ["Gaveta", "Cofre"],
      ["Despertador", "Campainha"],

      // Bathroom
      [["Chuveiro", "Ducha"], "Banheira"],
      [["Privada", "Vaso sanitário"], "Pia"],
      [["Sabonete", "Sabão"], ["Shampoo", "Xampu"]],
      ["Escova de dentes", ["Barbeador", "Aparelho de barbear", "Gilete"]],
      ["Papel higiênico", "Guardanapo"],
      ["Perfume", "Desodorante"],
      ["Batom", "Esmalte"],
      ["Pente", ["Chapinha", "Prancha"]],

      // Cleaning and fixing
      ["Vassoura", "Rodo"],
      [["Aspirador de pó", "Aspirador"], "Cortador de grama"],
      [["Ventilador", "Circulador de ar"], ["Secador de cabelo", "Secador"]],
      [["Máquina de lavar", "Lavadora"], ["Ferro de passar", "Ferro"]],
      [["Lixeira", "Lata de lixo", "Lixo"], ["Cesto de roupa", "Cesto de roupa suja"]],
      ["Balde", "Regador"],
      ["Martelo", "Chave de fenda"],
      ["Prego", "Parafuso"],
      ["Agulha", "Anzol"],
      [["Fita adesiva", "Durex"], "Cola"],

      // Screens, plugs and batteries
      [["Televisão", "TV", "Tevê"], "Computador"],
      [["Celular", "Telefone", "Smartphone"], "Tablet"],
      [["Controle remoto", "Controle"], "Calculadora"],
      [["Fone de ouvido", "Fone"], ["Caixa de som", "Alto-falante"]],
      ["Teclado", "Mouse"],
      ["Carregador", ["Extensão", "Extensão elétrica"]],
      ["Lanterna", "Vela"],

      // Backpack and desk
      ["Mochila", "Mala"],
      ["Carteira", "Bolsa"],
      ["Chave", "Cadeado"],
      [["Guarda-chuva", "Sombrinha"], ["Óculos de sol", "Óculos escuros"]],
      ["Lápis", "Caneta"],
      ["Livro", "Caderno"],
      ["Calendário", "Agenda"],

      // Closet
      ["Relógio", "Pulseira"],
      ["Brinco", "Anel"],
      ["Colar", "Gravata"],
      ["Boné", "Capacete"],
      ["Luva", "Meia"],
      ["Chinelo", "Pantufa"],
      ["Tênis", "Bota"],
      ["Pijama", "Roupão"],
    ]),
  },
  {
    key: "brasil",
    title: "Brasil em festa",
    icon: "party",
    items: pairs([
      // Dates to celebrate
      ["Carnaval", ["Festival de música", "Festival"]],
      [["Festa junina", "São João", "Arraial"], ["Réveillon", "Ano-Novo", "Virada do ano"]],
      ["Aniversário", "Casamento"],
      ["Formatura", ["Festa de 15 anos", "Festa de quinze anos", "Festa de debutante"]],
      [["Chá de bebê", "Chá de fraldas"], ["Amigo secreto", "Amigo oculto"]],
      ["Dia das Mães", "Dia dos Namorados"],
      [["Halloween", "Dia das Bruxas"], "Dia das Crianças"],
      [["Copa do Mundo", "Copa"], ["Olimpíadas", "Jogos Olímpicos"]],

      // At the party
      ["Carro alegórico", "Trio elétrico"],
      ["Máscara", "Peruca"],
      ["Confete", ["Glitter", "Purpurina"]],
      ["Convite", "Ingresso"],
      ["Buquê", "Véu"],
      [["Hino nacional", "Hino"], ["Parabéns", "Parabéns pra você"]],
      ["Festa surpresa", ["Pegadinha", "Trote"]],
      ["Karaokê", "Show de talentos"],
      ["Correio elegante", "Barraca do beijo"],
      ["Bingo", "Rifa"],
      [["Pingue-pongue", "Ping-pong", "Tênis de mesa"], ["Sinuca", "Bilhar"]],
      ["Dança das cadeiras", "Estátua"],
      ["Cabo de guerra", "Corrida de saco"],
      [["Pula-pula", "Cama elástica"], "Piscina de bolinhas"],
      ["Montanha-russa", "Roda-gigante"],

      // Music
      ["Samba", "Forró"],
      ["Funk", "Sertanejo"],
      ["Rock", "Reggae"],
      ["Capoeira", "Frevo"],
      ["Quadrilha", "Valsa"],
      ["Pandeiro", "Cavaquinho"],
      ["Berimbau", ["Sanfona", "Acordeão"]],

      // Around the country
      [["Rio de Janeiro", "Rio"], "Salvador"],
      [["São Paulo", "Sampa"], "Brasília"],
      ["Recife", "Fortaleza"],
      ["Curitiba", "Porto Alegre"],
      ["Bahia", ["Minas Gerais", "Minas"]],
      ["Amazônia", "Pantanal"],
      [["Cristo Redentor", "Cristo"], ["Pão de Açúcar", "Bondinho"]],
      [["Cataratas do Iguaçu", "Cataratas", "Foz do Iguaçu"], "Lençóis Maranhenses"],
      ["Maracanã", ["Sambódromo", "Sapucaí"]],
      ["Canoa", "Pedalinho"],
      ["Cangaceiro", "Gaúcho"],

      // Wild and legendary
      [["Onça-pintada", "Onça"], ["Mico-leão-dourado", "Mico-leão", "Mico"]],
      ["Capivara", ["Tamanduá", "Tamanduá-bandeira"]],
      [["Boto-cor-de-rosa", "Boto"], "Peixe-boi"],
      [["Saci", "Saci-pererê"], "Curupira"],
      ["Boitatá", "Mula sem cabeça"],
      [["Iara", "Mãe-d'água"], "Cuca"],
      ["Bicho-papão", ["Homem do saco", "Velho do saco"]],
      ["Papai Noel", ["Coelhinho da Páscoa", "Coelho da Páscoa"]],

      // On every screen
      [["Novela", "Telenovela"], ["Série", "Seriado"]],
      [["Desenho animado", "Desenho"], ["Gibi", "Quadrinhos", "HQ"]],
      [["Filme de terror", "Terror"], "Comédia romântica"],
      [["Telejornal", "Jornal"], "Podcast"],
      ["Videogame", "Jogo de tabuleiro"],
      ["Meme", ["Figurinha", "Sticker"]],
      ["Selfie", "Live"],
      ["Piada", "Fofoca"],
      [["Pênalti", "Cobrança de pênalti"], "Impedimento"],
      [["Torcida", "Torcida organizada"], "Escola de samba"],
    ]),
  },
];
