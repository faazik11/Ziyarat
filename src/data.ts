// Lieux livrés avec l'appli : utilisés au tout premier lancement sans réseau.
// Les lieux à jour (ajoutés / modifiés dans l'appli) sont dans Supabase, table ziyarat_lieux.

export type Zone = "medine" | "badr" | "mecque";

export interface Place {
  id: string;
  /** Nom affiché */
  n: string;
  /** Nom en arabe */
  ar: string;
  zone: Zone;
  /** Où c'est, en une ligne */
  area: string;
  lat: number;
  lon: number;
  /** Photo dans public/photos/ (vide = pas encore de photo) */
  img: string;
  /** Légende de la photo */
  cap?: string;
  /** Côté de l'étiquette sur la carte */
  side: "l" | "r";
  /** Décalage du point sur la carte (px), quand deux lieux se touchent */
  dx?: number;
  dy?: number;
  /** Position pas vérifiée */
  approx?: 1;
  /** Histoire, un paragraphe par ligne */
  st: string[];
  /** Ordre d'affichage (base de données) */
  ordre?: number;
}

export const ZONES: Record<Zone, string> = {
  medine: "Médine",
  badr: "Route de Badr",
  mecque: "La Mecque",
};

export const PLACES: Place[] = [
{id:"hamza",n:"Tombe de Hamza",ar:"قبر حمزة",zone:"medine",area:"Médine — cimetière des martyrs de Ouhoud",lat:24.5031,lon:39.6119,img:"photos/hamza.jpg",side:"r",
st:["Hamza, oncle du Messager, a été tué par Wahchi.",
"À côté de lui est enterré ʿAbdou l-Lah ibn Jahch, le frère de la femme du Messager, Asma.",
"Mousʿab ibn ʿOumayr est aussi enterré à côté. Il portait l'étendard lors de la bataille de Ouhoud. Son bras a été coupé : il a pris l'étendard avec son bras gauche, sa main a été touchée, et il a tenu l'étendard avec ce qui lui restait du bras en disant : « Mouhammad n'est qu'un messager, d'autres messagers l'ont précédé. » Il a continué jusqu'à être tué."]},
{id:"rawhah",n:"Bir Ar-Rawhah",ar:"بئر الروحاء",zone:"badr",area:"Route de Badr — vallée d'Ar-Rawhah",lat:24.0782,lon:39.1617,img:"photos/rawhah.jpg",side:"l",dx:-13,approx:1,
st:["Le Prophète s'est arrêté à ce puits, ainsi que 70 prophètes, et le prophète ʿIça s'y arrêtera aussi.",
"Le Prophète y a fait le woudouʾ, a bu de cette eau et a accompli la prière là où se trouve maintenant la petite mosquée, à côté du puits."]},
{id:"chifa",n:"Bir Ach-Chifa",ar:"بئر الشفاء",zone:"badr",area:"Route de Badr — près de Bir Ar-Rawhah",lat:24.0768,lon:39.1645,img:"photos/chifa.jpg",side:"r",dx:13,approx:1,
st:["Lorsque les musulmans ont terminé la bataille de Badr, ils sont venus boire à ce puits.",
"Ce puits avait été empoisonné par les juifs, car ils savaient que les musulmans allaient passer par là.",
"Le Messager y a mis de sa salive : le poison n'a pas fait effet, les musulmans ont bu de ce puits et n'ont subi aucun mal.",
"Cette eau est bonne pour les problèmes de peau, les reins et le foie."]},
{id:"badr",n:"Bataille de Badr",ar:"غزوة بدر",zone:"badr",area:"Badr — à 130 km au sud-ouest de Médine",lat:23.7800,lon:38.7906,img:"photos/badr.jpg",side:"r",
st:["La bataille de Badr a eu lieu deux ans après l'hégire du Prophète.",
"Les musulmans étaient à Médine et la plupart avaient laissé leurs affaires à La Mecque, car les associateurs refusaient de les laisser partir. Ceux qui arrivaient à partir le faisaient sans leurs biens, et les associateurs récupéraient ces biens pour faire du commerce avec.",
"Abou Soufyan, lorsqu'il n'était pas encore musulman, a pris avec lui 30 hommes et une caravane chargée de biens, et il s'est dirigé vers le Cham pour faire du commerce. Au retour, le Prophète a entendu parler de cette caravane et a mobilisé 313 personnes pour l'intercepter.",
"Abou Soufyan a été informé que le Prophète était sorti pour intercepter la caravane. Comme ils n'étaient pas nombreux, une trentaine environ, il a envoyé un émissaire à La Mecque pour prévenir les associateurs de Qouraych. Qouraych est sorti avec 950 hommes équipés.",
"Abou Soufyan a emprunté un autre chemin que le chemin habituel et il est arrivé à La Mecque avec la caravane. Mais Qouraych est quand même sorti combattre le Prophète, tout en sachant que la caravane était arrivée à La Mecque.",
"Ils sont arrivés vers la région de Badr, et le Messager a été informé qu'ils étaient sortis pour les combattre. Qouraych était plus nombreux que les musulmans, et Allah a envoyé les anges pour aider les musulmans. Les têtes des associateurs sautaient avant même que les musulmans ne les frappent.",
"Il y a eu 14 martyrs du côté des musulmans, et 70 morts et 70 prisonniers du côté des associateurs."]},
{id:"houdaybiyyah",n:"Pacte d'Al-Houdaybiyyah",ar:"مسجد الحديبية",zone:"mecque",area:"Mosquée d'Al-Houdaybiyyah (Ach-Choumaysi), à 24 km de La Mecque",lat:21.4421,lon:39.6257,img:"photos/houdaybiyyah.jpg",cap:"Mosquée d'Al-Houdaybiyyah",side:"l",
st:["Le pacte d'allégeance a eu lieu à Al-Houdaybiyyah. Ce pacte a eu une conséquence importante dans l'histoire musulmane et dans la propagation de l'Islam.",
"Durant l'année 6 de l'hégire, le Messager était à Médine et toujours en guerre contre les mécréants de Qouraych. Le Prophète voulait faire une ʿoumrah. Il a envoyé ʿOuthman ibn ʿAffan pour informer Qouraych qu'il n'était pas venu pour une bataille mais pour faire une ʿoumrah. ʿOuthman a tardé à revenir auprès du Prophète, et les musulmans qui étaient avec lui ont pensé qu'il avait été fait prisonnier.",
"Quand les mécréants de Qouraych ont reçu cette demande, ils l'ont refusée catégoriquement : ils refusaient que le Prophète entre à La Mecque pour accomplir la ʿoumrah sans qu'il y ait de bataille. Des tribus arabes ont alors servi d'intermédiaires pour trouver un accord entre le Prophète et Qouraych.",
"Qouraych a envoyé l'un des siens, Souhayl ibn ʿAmr, une sorte de diplomate habitué à négocier et qui recherchait la paix en général. Lorsque le Prophète l'a vu et a compris qu'il avait été choisi par Qouraych, il a dit : Qouraych veut un accord, un pacte.",
"Le Prophète a demandé à un compagnon d'écrire le pacte : c'est ʿAli qui l'a écrit. Il a commencé par « Bismi l-Lahi r-Rahmani r-Rahim ». Souhayl, voyant cela, lui a dit : non, enlève cela et mets une autre formule, « Bismika l-Lahoumma ». Le Prophète a demandé à ʿAli d'effacer et d'écrire cette parole, car elle n'était pas de la mécréance.",
"Puis il a écrit : « Ceci est ce sur quoi s'est entendu le Prophète Mouhammad avec Souhayl ibn ʿAmr. » Souhayl a dit : non, efface « Mouhammadoun Rasoulou l-Lah », car cela voudrait dire que nous reconnaissons qu'il est prophète, or nous ne reconnaissons pas sa prophétie. Le Messager a donc demandé à ʿAli d'effacer et d'écrire « Mouhammad ibn ʿAbdi l-Lah ». ʿAli a dit : ô Messager, comment vais-je effacer, alors que moi je reconnais que tu es le Messager d'Allah ? Alors le Messager, qui ne lisait pas et n'écrivait pas, lui a demandé où il l'avait écrit, puis c'est lui-même qui l'a effacé.",
"Ils en sont ainsi arrivés à conclure un pacte de paix d'une durée de dix ans.",
"Dans ce pacte, ils ont aussi demandé qu'il soit écrit que celui qui quitte Qouraych en étant musulman pour rejoindre le Prophète à Médine soit renvoyé à La Mecque, et que celui qui, parmi ceux qui étaient avec le Prophète, apostasie et part chez eux, reste chez eux. Et que ceux qui étaient venus faire la ʿoumrah repartent sans rester, et reviennent l'année suivante s'ils le veulent.",
"Le Messager a accepté ces conditions. La plupart des compagnons n'ont pas compris cette décision. ʿOumar n'avait pas compris : il a demandé à Abou Bakr de lui expliquer ce qu'il y avait derrière ce pacte. Abou Bakr lui a expliqué que, parmi les sagesses, durant ces dix années où ils pourraient entrer à La Mecque, le Prophète ferait son appel, l'Islam se propagerait et la force des musulmans grandirait.",
"Le pacte prévoyait aussi que celui qui voulait se joindre au côté de Mouhammad le pouvait, et que celui qui voulait rejoindre le côté de Qouraych le pouvait. La tribu de Khouzaʿah s'est mise du côté du Messager, et la tribu des Banou Bakr du côté de Qouraych.",
"Au bout de deux années, la tribu de Bakr a rompu le pacte et attaqué la tribu de Khouzaʿah. Le nombre des musulmans était alors grand ; le Prophète a appelé au jihad pour conquérir La Mecque. En chemin, plusieurs tribus se sont jointes aux musulmans et leur nombre est monté à 10 000, ce qui était beaucoup pour l'époque. Qouraych a compris qu'ils n'avaient pas la force de les arrêter.",
"Quand le Messager est entré à La Mecque avec les musulmans, ils l'ont conquise sans bataille. Le Messager a récupéré les clés de la Kaʿbah et a prié à l'intérieur."]},
{id:"hira",n:"Grotte Hira",ar:"غار حراء",zone:"mecque",area:"Jabal an-Nour, au nord-est de La Mecque",lat:21.4576,lon:39.8594,img:"photos/hira.jpg",side:"r",dy:-4,
st:["Endroit béni où le Messager a reçu la révélation.",
"Cinq ans avant que le Prophète ne reçoive la révélation, l'Islam s'était interrompu parmi les humains sur terre, hormis chez le Prophète.",
"Vers l'âge de 35 ans, il venait dans cette grotte pour adorer Allah : il s'éloignait de son peuple et y venait environ un mois par an.",
"Vers l'âge de 40 ans, l'ange Jibril est venu à lui et l'a serré. En le serrant, il lui a transmis une force afin de supporter ce qui allait venir. Il lui a dit « Iqraʾ », et le Messager a répondu « Ma ana biqariʾ » (« Qu'est-ce que je récite ? »).",
"Puis il lui a dit une deuxième fois « Iqraʾ », et le Messager a répondu « Ma ana biqariʾ ». Puis il lui a dit une troisième fois « Iqraʾ bismi rabbika l-ladhi khalaq » et lui a cité les premiers versets de sourat Al-ʿAlaq. Là, l'ange Jibril a informé le Prophète qu'il était choisi par Allah pour appeler les gens à l'Islam.",
"La révélation a duré environ 23 ans, et le Messager est décédé à l'âge de 63 ans."]},
{id:"thawr",n:"Grotte Thawr",ar:"غار ثور",zone:"mecque",area:"Jabal Thawr, au sud de La Mecque",lat:21.3772,lon:39.8498,img:"",side:"r",dy:6,
st:["Allah a accordé au Messager la force de 40 hommes. Le Prophète était courageux, il n'avait pas peur et n'était pas lâche.",
"Le Prophète a émigré par ordre d'Allah. Il a subi beaucoup de nuisances à La Mecque et il y est resté jusqu'à ce qu'Allah lui ordonne d'émigrer.",
"Les associateurs voulaient tuer le Prophète. Il est donc entré dans la grotte avec Abou Bakr, et ils y sont restés trois jours.",
"Une araignée a tissé sa toile à l'entrée de la grotte et un pigeon y a fait son nid. Quand les associateurs ont vu cela, ils ne sont pas entrés et sont repartis.",
"Lorsqu'ils sont arrivés à la grotte, Abou Bakr est entré en premier pour vérifier qu'il n'y avait rien de nuisible. Il a vu des trous et les a bouchés avec des tissus. Il restait un trou, qu'Abou Bakr a bouché avec son pied. À l'intérieur, une bête l'a piqué ; la douleur était telle qu'il a pleuré, mais il n'a pas retiré son pied.",
"Une larme est tombée sur le Prophète, qui avait la tête posée sur la cuisse d'Abou Bakr. En la sentant, il lui a dit : « Qu'est-ce qui t'arrive, ô Abou Bakr ? » Abou Bakr lui a expliqué, et le Prophète a pris de sa salive et l'a passée sur l'endroit de la piqûre : la douleur est partie."]}
];
