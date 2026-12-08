// Lista pronta de Comodidades: as categorias do Airbnb mais acessibilidade. A ajuda do Airbnb só publica as
// categorias; os itens foram montados aqui. A chave é o que vai para o banco: o rótulo pode mudar, a chave não.

type Category = { key: string; label: string; items: Record<string, string> };

export const AMENITY_CATEGORIES = [
  {
    key: "essentials",
    label: "Básico",
    items: {
      wifi: "Wi-Fi",
      bed_linen: "Roupa de cama",
      towels: "Toalhas",
      pillows_blankets: "Travesseiros e cobertores extras",
      toilet_paper: "Papel higiênico",
      soap: "Sabonete",
      hot_water: "Água quente",
      drinking_water: "Água potável ou filtro",
    },
  },
  {
    key: "bathroom",
    label: "Banheiro",
    items: {
      hair_dryer: "Secador de cabelo",
      shampoo: "Xampu",
      conditioner: "Condicionador",
      shower_gel: "Sabonete líquido",
      bathtub: "Banheira",
      bidet: "Ducha higiênica ou bidê",
      outdoor_shower: "Chuveiro externo",
    },
  },
  {
    key: "bedroom_laundry",
    label: "Quarto e lavanderia",
    items: {
      washer: "Máquina de lavar roupa",
      dryer: "Secadora de roupa",
      drying_rack: "Varal",
      iron: "Ferro de passar",
      hangers: "Cabides",
      wardrobe: "Guarda-roupa",
      blackout: "Cortinas blecaute",
      mosquito_net: "Mosquiteiro ou telas nas janelas",
    },
  },
  {
    key: "entertainment",
    label: "Entretenimento",
    items: {
      tv: "TV",
      streaming: "Streaming ou TV a cabo",
      sound_system: "Som ou caixa de som",
      books: "Livros",
      board_games: "Jogos de tabuleiro e baralho",
      video_game: "Videogame",
      pool_table: "Mesa de sinuca ou pebolim",
    },
  },
  {
    key: "family",
    label: "Família",
    items: {
      crib: "Berço",
      high_chair: "Cadeira de alimentação",
      baby_bathtub: "Banheira de bebê",
      kids_toys: "Brinquedos",
      safety_gates: "Grades de proteção",
      window_guards: "Redes ou grades nas janelas",
      outlet_covers: "Protetores de tomada",
    },
  },
  {
    key: "climate",
    label: "Climatização",
    items: {
      air_conditioning: "Ar-condicionado",
      ceiling_fan: "Ventilador de teto",
      portable_fan: "Ventilador portátil",
      heating: "Aquecedor",
      fireplace: "Lareira",
    },
  },
  {
    key: "safety",
    label: "Segurança doméstica",
    items: {
      smoke_alarm: "Detector de fumaça",
      co_alarm: "Detector de monóxido de carbono",
      fire_extinguisher: "Extintor de incêndio",
      first_aid: "Kit de primeiros socorros",
      bedroom_lock: "Fechadura na porta dos quartos",
      safe: "Cofre",
      outdoor_camera: "Câmera externa",
      noise_sensor: "Sensor de ruído",
    },
  },
  {
    key: "internet_office",
    label: "Internet e escritório",
    items: {
      workspace: "Espaço para trabalhar",
      ethernet: "Internet por cabo",
      monitor: "Monitor",
      printer: "Impressora",
    },
  },
  {
    key: "kitchen",
    label: "Cozinha e sala de jantar",
    items: {
      kitchen: "Cozinha",
      fridge: "Geladeira",
      freezer: "Freezer",
      stove: "Fogão",
      oven: "Forno",
      microwave: "Micro-ondas",
      air_fryer: "Airfryer",
      dishwasher: "Lava-louças",
      coffee_maker: "Cafeteira",
      kettle: "Chaleira elétrica",
      blender: "Liquidificador",
      sandwich_maker: "Sanduicheira",
      toaster: "Torradeira",
      cookware: "Panelas",
      tableware: "Pratos, copos e talheres",
      wine_glasses: "Taças",
      cooking_basics: "Sal, óleo e temperos",
      dining_table: "Mesa de jantar",
    },
  },
  {
    key: "location",
    label: "Características da localização",
    items: {
      beachfront: "De frente para a praia",
      beach_access: "Acesso à praia",
      lake_access: "Acesso a lago ou rio",
      sea_view: "Vista para o mar",
      mountain_view: "Vista para a montanha",
      private_entrance: "Entrada privativa",
      gated_community: "Condomínio fechado",
      doorman: "Portaria",
    },
  },
  {
    key: "outdoor",
    label: "Parte externa",
    items: {
      balcony: "Varanda ou sacada",
      backyard: "Quintal",
      barbecue: "Churrasqueira",
      outdoor_furniture: "Móveis externos",
      outdoor_dining: "Área de refeições ao ar livre",
      hammock: "Rede",
      fire_pit: "Fogueira ou fogo de chão",
      beach_gear: "Cadeiras de praia e guarda-sol",
      bikes: "Bicicletas",
    },
  },
  {
    key: "parking_facilities",
    label: "Estacionamento e instalações",
    items: {
      free_parking: "Estacionamento gratuito no local",
      paid_parking: "Estacionamento pago",
      street_parking: "Estacionamento na rua",
      ev_charger: "Carregador de carro elétrico",
      elevator: "Elevador",
      private_pool: "Piscina privativa",
      shared_pool: "Piscina compartilhada",
      hot_tub: "Hidromassagem",
      sauna: "Sauna",
      gym: "Academia",
    },
  },
  {
    key: "accessibility",
    label: "Acessibilidade",
    items: {
      accessible_parking: "Vaga para pessoas com deficiência",
      lit_path: "Caminho iluminado até a entrada",
      step_free_entrance: "Entrada sem degraus",
      wide_entrance: "Porta de entrada com mais de 81 cm",
      step_free_rooms: "Acesso aos cômodos sem degraus",
      wide_bedroom_door: "Porta do quarto com mais de 81 cm",
      step_free_shower: "Chuveiro sem degrau",
      shower_chair: "Cadeira de banho",
      shower_grab_bar: "Barra de apoio no chuveiro",
      toilet_grab_bar: "Barra de apoio no vaso sanitário",
      hoist: "Guincho de teto, móvel ou de piscina",
    },
  },
] as const satisfies readonly Category[];

export type AmenityCategory = (typeof AMENITY_CATEGORIES)[number]["key"];

export const AMENITY_STATUSES = ["yes", "no", "unknown"] as const;
export type AmenityStatus = (typeof AMENITY_STATUSES)[number];
export const AMENITY_STATUS_LABEL: Record<AmenityStatus, string> = { yes: "Tem", no: "Não tem", unknown: "Não informado" };

export const CATALOG_KEYS: ReadonlySet<string> = new Set(AMENITY_CATEGORIES.flatMap((c) => Object.keys(c.items)));
export const isCategory = (key: string): key is AmenityCategory => AMENITY_CATEGORIES.some((c) => c.key === key);
