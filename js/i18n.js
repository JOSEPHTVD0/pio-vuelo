/* Idiomas (v3.25): español (base), inglés y portugués.
   Traduce la interfaz en vivo: recorre el texto de la pantalla y cambia las
   frases conocidas por su traducción. Lo que no esté en el diccionario se queda
   en español (los nombres de ítems y textos largos de ayuda). El diccionario
   ignora emojis/signos al inicio y al final para servir en todos los paneles. */
(function () {
  'use strict';
  /* es | en | pt  (sin emojis al inicio) */
  var RAW = [
    'Ajustes|Settings|Configurações', 'Amigos|Friends|Amigos', 'Ayuda|Help|Ajuda', 'Con metas|Goal mode|Com metas',
    'Continuar|Continue|Continuar', 'Crear mi cuenta|Create my account|Criar minha conta', 'DISPARAR|SHOOT|ATIRAR',
    'Desafío diario|Daily challenge|Desafio diário', 'Distancia|Distance|Distância', 'Duelo|Duel|Duelo',
    'ELEGIR MODO|CHOOSE MODE|ESCOLHER MODO', 'Elige un modo y supera tu récord.|Pick a mode and beat your record.|Escolha um modo e supere seu recorde.',
    'Entendido|Got it|Entendi', 'Espacio|Space|Espaço', 'Esquiva los tubos y recoge monedas|Dodge the pipes and collect coins|Desvie dos tubos e colete moedas',
    'Eventos|Events|Eventos', 'GAME OVER|GAME OVER|FIM DE JOGO', 'Inicio|Home|Início', 'Inventario|Inventory|Inventário',
    'JUGAR|PLAY|JOGAR', 'Jefe|Boss|Chefe', 'Jugador|Player|Jogador', 'Libre|Free|Livre', 'Mapas|Maps|Mapas', 'Mapa táctico|Tactical map|Mapa tático',
    'Misiones|Missions|Missões', 'Monedas|Coins|Moedas', 'Multijugador|Multiplayer|Multijogador', 'Nido|Nest|Ninho', 'Novedades|News|Novidades',
    'Nivel|Level|Nível', 'PAUSA|PAUSED|PAUSA', 'Pausa|Pause|Pausa', 'Pase|Pass|Passe', 'Pase de vuelo|Flight pass|Passe de voo', 'Perfil|Profile|Perfil',
    'Premio|Reward|Prêmio', 'Prepárate|Get ready|Prepare-se', 'Puntos|Points|Pontos', 'Pío Vuelo|Pío Vuelo|Pío Vuelo', 'RACHA|STREAK|SEQUÊNCIA',
    'REINTENTAR|RETRY|TENTAR DE NOVO', 'RÉCORD|RECORD|RECORDE', 'Récord|Record|Recorde', 'Récords|Records|Recordes', 'Seguir como invitado|Continue as guest|Continuar como convidado',
    'Tiempo|Time|Tempo', 'Tienda|Shop|Loja', 'Toca la pantalla para volar|Tap the screen to fly|Toque na tela para voar', 'Tu primer vuelo te espera|Your first flight awaits|Seu primeiro voo espera por você',
    'VOLVER|BACK|VOLTAR', 'VUELOS|FLIGHTS|VOOS', 'Ver guía|View guide|Ver guia', 'Viento|Wind|Vento', 'Volver|Back|Voltar', 'Vuelo|Flight|Voo',
    'XP|XP|XP', 'Ya tengo cuenta|I already have an account|Já tenho conta', 'Zen|Zen|Zen', 'Rival|Rival|Rival', 'Tú|You|Você',
    '¿Cómo quieres volar hoy?|How do you want to fly today?|Como você quer voar hoje?', 'Reiniciar|Restart|Reiniciar', 'Salir|Exit|Sair',
    'Guarda tu progreso|Save your progress|Salve seu progresso', 'ACCESOS RÁPIDOS|QUICK ACCESS|ACESSOS RÁPIDOS', 'LISTO PARA VOLAR|READY TO FLY|PRONTO PARA VOAR',
    '¡Subiste de nivel!|Level up!|Você subiu de nível!', '¡Subiste de nivel de jugador!|Player level up!|Você subiu de nível de jogador!',
    'Replay|Replay|Replay', 'Practicar ahora|Practice now|Praticar agora', 'MÁS|MORE|MAIS', 'ACTIVIDADES|ACTIVITIES|ATIVIDADES',
    'Compartir|Share|Compartilhar', 'VOLVER A VOLAR|FLY AGAIN|VOLTAR A VOAR', 'NIDO|NEST|NINHO', '¡CONTRARRELÓJ SUPERADO!|TIME TRIAL CLEARED!|CONTRARRELÓGIO SUPERADO!',
    'Bienvenido a Pío Vuelo|Welcome to Pío Vuelo|Bem-vindo ao Pío Vuelo', 'Recompensa diaria|Daily reward|Recompensa diária', 'Rompe récords|Break records|Quebre recordes',
    'ARCADE • AVENTURA • RÉCORDS|ARCADE • ADVENTURE • RECORDS|ARCADE • AVENTURA • RECORDES',
    'Esquiva, mejora tu ave y rompe tu mejor marca.|Dodge, upgrade your bird and beat your best score.|Desvie, melhore sua ave e quebre sua melhor marca.',
    'Usa habilidades en pleno vuelo y mejora tu marca en cada modo.|Use abilities mid-flight and improve your score in every mode.|Use habilidades em pleno voo e melhore sua marca em cada modo.',
    'Es tu primer vuelo. Crea una cuenta para guardar tus monedas, nivel y récords, y poder recuperarlos en otro dispositivo.|This is your first flight. Create an account to save your coins, level and records, and recover them on another device.|É seu primeiro voo. Crie uma conta para salvar suas moedas, nível e recordes e recuperá-los em outro dispositivo.',
    'Si sigues como invitado, el progreso solo se guardará en este dispositivo.|If you continue as a guest, progress will only be saved on this device.|Se continuar como convidado, o progresso só será salvo neste dispositivo.',
    'Toca la pantalla o pulsa|Tap the screen or press|Toque na tela ou pressione', 'para aletear.|to flap.|para bater as asas.',
    'Esquiva los tubos y recoge monedas.|Dodge the pipes and collect coins.|Desvie dos tubos e colete moedas.',
    'Mostrar mapa|Show map|Mostrar mapa', 'Ocultar mapa|Hide map|Ocultar mapa', 'Minimizar mapa|Minimize map|Minimizar mapa',
    'Disparar al enemigo|Shoot the enemy|Atirar no inimigo', 'Activar o desactivar sonido|Toggle sound|Ativar ou desativar som', 'Piezas|Parts|Peças',
    /* paneles y ajustes */
    'Tienda|Shop|Loja', 'Aves, sombreros, estelas y herramientas para volar con estilo.|Birds, hats, trails and tools to fly in style.|Aves, chapéus, rastros e ferramentas para voar com estilo.',
    'Elige dónde volar: cada mapa tiene su propio estilo.|Choose where to fly: every map has its own style.|Escolha onde voar: cada mapa tem seu próprio estilo.',
    'Sonido, gráficos, controles y cuenta.|Sound, graphics, controls and account.|Som, gráficos, controles e conta.',
    'Completa objetivos y reclama monedas, piezas y más.|Complete goals and claim coins, parts and more.|Complete objetivos e resgate moedas, peças e mais.',
    'Tus mejores marcas y el ranking mundial.|Your best scores and the world ranking.|Suas melhores marcas e o ranking mundial.',
    'Eventos con premios por tiempo limitado.|Limited-time events with prizes.|Eventos com prêmios por tempo limitado.',
    'Guía rápida: controles, modos y trucos.|Quick guide: controls, modes and tips.|Guia rápido: controles, modos e dicas.',
    'Tu nombre, estadísticas y cuenta en la nube.|Your name, stats and cloud account.|Seu nome, estatísticas e conta na nuvem.',
    'Sonido|Sound|Som', 'Música|Music|Música', 'Volumen efectos|Effects volume|Volume dos efeitos', 'Volumen música|Music volume|Volume da música',
    'Vibración|Vibration|Vibração', 'Sacudida de pantalla|Screen shake|Tremor de tela', 'Reducir movimiento|Reduce motion|Reduzir movimento',
    'Notificaciones|Notifications|Notificações', 'Animaciones de interfaz|Interface animations|Animações da interface', 'Confirmar compras|Confirm purchases|Confirmar compras',
    'Flap al soltar|Flap on release|Bater asas ao soltar', 'Gravedad lunar|Moon gravity|Gravidade lunar', 'Contraste alto|High contrast|Alto contraste',
    'Límite de FPS|FPS limit|Limite de FPS', 'Idioma|Language|Idioma', 'Cerrar sesión|Sign out|Sair', 'Reiniciar todo el progreso|Reset all progress|Reiniciar todo o progresso',
    'Sí, borrar|Yes, delete|Sim, apagar', 'Cancelar|Cancel|Cancelar', 'Cerrar|Close|Fechar', 'Luego|Later|Depois', 'Ahora no|Not now|Agora não', 'Aceptar|Accept|Aceitar', 'Rechazar|Decline|Recusar',
    'Comprar|Buy|Comprar', 'Reclamar|Claim|Resgatar', 'Reclamar todo|Claim all|Resgatar tudo', 'Reclamar hoy|Claim today|Resgatar hoje', 'Reclamar recompensa|Claim reward|Resgatar recompensa',
    'En uso|In use|Em uso', 'Ya lo tienes|Already owned|Você já tem', 'Ir a la tienda|Go to shop|Ir à loja', 'Ver el pase|View the pass|Ver o passe', 'Ver récords|View records|Ver recordes',
    'Sin conexión|Offline|Sem conexão', 'En línea|Online|Online', 'En vivo|Live|Ao vivo', 'Sin límite|Unlimited|Sem limite', 'Sin sombrero|No hat|Sem chapéu',
    'Aves|Birds|Aves', 'Sombreros|Hats|Chapéus', 'Estelas|Trails|Rastros', 'Herramientas|Tools|Ferramentas', 'Huevos|Eggs|Ovos', 'Decoración|Decor|Decoração',
    'Ahora|Now|Agora', 'Hoy|Today|Hoje', 'Mejor puntuación|Best score|Melhor pontuação', 'Puntuación|Score|Pontuação', 'Posición|Position|Posição', 'Tu puesto|Your rank|Sua posição',
    'Monedas recogidas|Coins collected|Moedas coletadas', 'Monedas gastadas|Coins spent|Moedas gastas', 'Obstáculos superados|Obstacles passed|Obstáculos superados',
    'Tubos de la IA|AI pipes|Tubos da IA', 'Tus tubos|Your pipes|Seus tubos', 'Tiempo de vuelo|Flight time|Tempo de voo', 'Récord de puntos|Points record|Recorde de pontos',
    '¡RÉCORD ROTO!|NEW RECORD!|RECORDE QUEBRADO!', '¡GANASTE EL DUELO!|YOU WON THE DUEL!|VOCÊ VENCEU O DUELO!', '¡GANASTE LA CARRERA!|YOU WON THE RACE!|VOCÊ VENCEU A CORRIDA!',
    '¡META COMPLETADA!|GOAL COMPLETED!|META CONCLUÍDA!', 'PARTIDA TERMINADA|GAME FINISHED|PARTIDA ENCERRADA', 'DUELO TERMINADO|DUEL OVER|DUELO ENCERRADO',
    'CREAR SALA|CREATE ROOM|CRIAR SALA', 'OTRA SALA|ANOTHER ROOM|OUTRA SALA', 'Sala cerrada|Room closed|Sala fechada', 'Código copiado|Code copied|Código copiado',
    'Invitar|Invite|Convidar', 'Retar|Challenge|Desafiar', 'Reportar jugador|Report player|Denunciar jogador', 'Trampas|Cheating|Trapaça', 'Insultos|Insults|Insultos',
    'Abandona partidas|Quits matches|Abandona partidas', 'Otro motivo|Other reason|Outro motivo', 'Reporte enviado. ¡Gracias por cuidar la comunidad!|Report sent. Thanks for looking after the community!|Denúncia enviada. Obrigado por cuidar da comunidade!',
    'Quitar amigo|Remove friend|Remover amigo', 'Solicitudes|Requests|Solicitações', 'Aún no tienes amigos. Comparte tu código o escribe el de un amigo arriba.|You have no friends yet. Share your code or enter a friend\'s code above.|Você ainda não tem amigos. Compartilhe seu código ou digite o de um amigo acima.',
    'Ahora son amigos!|You are now friends!|Agora vocês são amigos!', 'Tu código|Your code|Seu código',
    'Tutorial completado! +50|Tutorial complete! +50|Tutorial concluído! +50',
    'Toca la pantalla (o Espacio) para aletear|Tap the screen (or Space) to flap|Toque na tela (ou Espaço) para bater as asas',
    'Recoge 2 monedas doradas|Collect 2 golden coins|Colete 2 moedas douradas', 'Listo, ya sabes volar!|Done, you know how to fly!|Pronto, você já sabe voar!',
    'Saltar|Skip|Pular', 'Practicar|Practice|Praticar', 'Fuera de temporada|Out of season|Fora de temporada', 'Tienda de temporada|Seasonal shop|Loja de temporada',
    'Reclamado|Claimed|Resgatado', 'Reclamar recompensa|Claim reward|Resgatar recompensa', 'Evento de Navidad|Christmas event|Evento de Natal', 'Evento de Halloween|Halloween event|Evento de Halloween',
    'Evento de San Valentín|Valentine\'s event|Evento de Dia dos Namorados', 'Navidad|Christmas|Natal', 'San Valentín|Valentine\'s Day|Dia dos Namorados',
    'Vuelve mañana!|Come back tomorrow!|Volte amanhã!', 'Racha de|Streak of|Sequência de', 'Buenos días|Good morning|Bom dia', 'Buenas tardes|Good afternoon|Boa tarde', 'Buenas noches|Good evening|Boa noite',
    'Exclusivos a la venta|Exclusives on sale|Exclusivos à venda', 'Mis exclusivos|My exclusives|Meus exclusivos', 'Exclusivas a la venta|Exclusives on sale|Exclusivas à venda', 'Edición exclusiva|Exclusive edition|Edição exclusiva',
    'Cómo jugar|How to play|Como jogar', 'Colección|Collection|Coleção', 'Misión completada|Mission complete|Missão concluída', 'Mapa desbloqueado|Map unlocked|Mapa desbloqueado',
    'No tienes suficientes monedas|Not enough coins|Você não tem moedas suficientes', 'Te faltan monedas|You need more coins|Faltam moedas', 'No hay conexión.|No connection.|Sem conexão.',
    'Cargando|Loading|Carregando', 'Recompensa diaria disponible|Daily reward available|Recompensa diária disponível', 'Racha diaria|Daily streak|Sequência diária', 'Cada semana completa sube los premios un 10 %|Each completed week raises rewards by 10%|Cada semana completa aumenta os prêmios em 10%', 'Si faltas un día, se perdona (1 vez por semana)|If you miss a day, it is forgiven (once a week)|Se você faltar um dia, ele é perdoado (1 vez por semana)', 'Cada semana completa, los premios suben un 10 por ciento|Each completed week, rewards go up 10 percent|A cada semana completa, os prêmios sobem 10 por cento', 'Guardar|Save|Salvar', 'Buscar|Search|Buscar', 'Todo|All|Tudo', 'Activar|Enable|Ativar', 'Desactivado|Off|Desativado', 'Activado|On|Ativado',
    'Los eventos se actualizan desde el panel de control|Events are updated from the control panel|Os eventos são atualizados pelo painel de controle',
    'No hay eventos activos ahora mismo. Vuelve más tarde|There are no active events right now. Come back later|Não há eventos ativos agora. Volte mais tarde',
    'Agrega amigos con su código e invítalos directo a tus salas|Add friends with their code and invite them straight to your rooms|Adicione amigos pelo código e convide-os direto para suas salas',
    'Tu código de amigo|Your friend code|Seu código de amigo',
    'Conecta con tu cuenta para usar amigos|Sign in to use friends|Conecte sua conta para usar amigos',
    'Tu hogar crece con cada moneda que recoges en vuelo|Your home grows with every coin you collect in flight|Seu lar cresce a cada moeda coletada em voo',
    'Próximo nivel|Next level|Próximo nível',
    'Ramas vacías|Empty branches|Galhos vazios',
    'Sin huevos incubando|No eggs incubating|Sem ovos incubando',
    'Tus herramientas, escudos y piezas listas para usar|Your tools, shields and parts ready to use|Suas ferramentas, escudos e peças prontas para usar',
    'Aún no tienes sombreros. Se compran en la tienda|You have no hats yet. Buy them in the shop|Você ainda não tem chapéus. Compre-os na loja',
    'Sin compras ni mejoras todavía|No purchases or upgrades yet|Sem compras nem melhorias ainda',
    'Sin estela|No trail|Sem rastro',
    'Sin adorno|No ornament|Sem enfeite',
    'Sin alfombra|No rug|Sem tapete',
    'Sin luces|No lights|Sem luzes',
    'Sin planta|No plant|Sem planta',
    'Decoración|Decor|Decoração',
    'Lo último del juego: actualizaciones, avisos y eventos|Latest from the game: updates, notices and events|Novidades do jogo: atualizações, avisos e eventos',
    'Actualización|Update|Atualização',
    'Nuevo|New|Novo',
    'Pase Prémium|Premium Pass|Passe Premium',
    'Línea Gratuita|Free track|Linha gratuita',
    'Línea Prémium|Premium track|Linha premium',
    'Desbloquea mapas alcanzando nuevos récords|Unlock maps by reaching new records|Desbloqueie mapas alcançando novos recordes',
    'Volumen general|Master volume|Volume geral',
    'Comodidad|Comfort|Conforto',
    'Buscar en ajustes|Search settings|Buscar nas configurações',
    'Calidad|Quality|Qualidade',
    'Sonido y música|Sound and music|Som e música',
    'Controles|Controls|Controles',
    'Cuenta|Account|Conta',
    'Juego|Game|Jogo',
    'Pantalla completa|Fullscreen|Tela cheia',
    'Bienvenido! Tienes 80 monedas para empezar|Welcome! You have 80 coins to start|Bem-vindo! Você tem 80 moedas para começar',
    'Semilla del día|Seed of the day|Semente do dia',
    'Desafío del Día|Challenge of the Day|Desafio do Dia',
    'Cielo Prémium|Premium Sky|Céu Premium',
    'Día Soleado|Sunny Day|Dia Ensolarado',
    'Pío Clásico|Classic Pío|Pío Clássico',
    'El legendario pajarito amarillo|The legendary little yellow bird|O lendário passarinho amarelo',
    'Estela de Nieve|Snow Trail|Rastro de Neve',
    'Gorro de Santa|Santa Hat|Gorro de Papai Noel',
    'Árbol de Navidad|Christmas Tree|Árvore de Natal',
    'Luces de Navidad|Christmas Lights|Luzes de Natal',
    'Póster de Santa|Santa Poster|Pôster do Papai Noel',
    'Pío Noel|Santa Pío|Pío Noel',
    'Pío Reno|Reindeer Pío|Pío Rena',
    'Nieve, regalos y piezas festivas para tu nido|Snow, gifts and festive pieces for your nest|Neve, presentes e peças festivas para o seu ninho',
    'Recoge monedas en vuelo para ganar premios|Collect coins in flight to win prizes|Colete moedas em voo para ganhar prêmios',
    'EVENTO DE NAVIDAD|CHRISTMAS EVENT|EVENTO DE NATAL',
    'EVENTO DE HALLOWEEN|HALLOWEEN EVENT|EVENTO DE HALLOWEEN',
    'EVENTO DE SAN VALENTÍN|VALENTINE\'S EVENT|EVENTO DE DIA DOS NAMORADOS',
    'Tienda de temporada (solo mientras dura)|Seasonal shop (only while it lasts)|Loja de temporada (só enquanto durar)',
    'Reportar|Report|Denunciar',
    'Retar|Challenge|Desafiar',
    'Quitar|Remove|Remover',
    'Mejorar|Upgrade|Melhorar',
    'Reparar|Repair|Reparar',
    'Equipar|Equip|Equipar',
    'Equipado|Equipped|Equipado',
    'Reclamadas|Claimed|Resgatadas',
    'Listas|Ready|Prontas',
    'Diarias|Daily|Diárias',
    'Semanales|Weekly|Semanais',
    'Logros|Achievements|Conquistas',
    'Ranking mundial|World ranking|Ranking mundial',
    'Tabla local|Local table|Tabela local',
    'Mejor racha|Best streak|Melhor sequência',
    'Partidas jugadas|Games played|Partidas jogadas',
    // Eventos (js/events.js)
    'Jugar|Play|Jogar',
    'Qué hacer|What to do|O que fazer',
    'Juega cualquier partida.|Play any game.|Jogue qualquer partida.',
    'El aumento se aplica solo a todo lo que ganes volando.|The boost applies automatically to everything you earn flying.|O aumento vale sozinho para tudo o que você ganhar voando.',
    'Subes de nivel más rápido en cada partida, sin activar nada.|You level up faster in every game, with nothing to activate.|Você sobe de nível mais rápido em cada partida, sem ativar nada.',
    'Puedes volar en él sin comprarlo mientras dure el evento.|You can fly in it for free while the event lasts.|Você pode voar nele sem comprar enquanto o evento durar.',
    'Usar mapa|Use map|Usar mapa',
    'Completa la misión|Complete the mission|Complete a missão',
    'El progreso cuenta desde que empieza el evento.|Progress counts from the start of the event.|O progresso conta desde o início do evento.',
    'Cada misión tiene su propio premio.|Each mission has its own prize.|Cada missão tem seu próprio prêmio.',
    'Suma con todos los jugadores|Add up with all players|Some com todos os jogadores',
    'Al llegar a cada meta, todos pueden reclamar el premio.|When each goal is reached, everyone can claim the prize.|Ao chegar a cada meta, todos podem resgatar o prêmio.',
    'Reclama el premio final|Claim the final prize|Resgate o prêmio final',
    'Se desbloquea al completar todas las misiones.|Unlocks when you complete all missions.|Desbloqueia ao completar todas as missões.',
    'Es un regalo por entrar: tócalo y es tuyo.|It is a gift for joining: tap it and it is yours.|É um presente por entrar: toque e é seu.',
    'Premio final|Final prize|Prêmio final',
    'Reclamar premio|Claim prize|Resgatar prêmio',
    'Reclamado|Claimed|Resgatado',
    'Completada|Completed|Concluída',
    'Falta 1 misión|1 mission left|Falta 1 missão',
    'Meta de la comunidad|Community goal|Meta da comunidade',
    'Termina en|Ends in|Termina em',
    'Empieza en|Starts in|Começa em',
    'Próximamente|Coming soon|Em breve',
    'Reto|Challenge|Desafio',
    'Temporada|Season|Temporada',
    'Bonus|Bonus|Bônus',
    'Comunidad|Community|Comunidade',
    'Ir a multijugador|Go to multiplayer|Ir ao multijogador',
    'Ver misiones|See missions|Ver missões',
    'Ver premio|See prize|Ver prêmio',
    'Tu progreso|Your progress|Seu progresso',
    'Recoge monedas en vuelo|Collect coins in flight|Colete moedas em voo',
    'Cada moneda que ganas jugando suma para el evento, en cualquier modo.|Every coin you earn playing counts for the event, in any mode.|Cada moeda que você ganha jogando conta para o evento, em qualquer modo.',
    'No se gastan.|They are not spent.|Elas não são gastas.',
    'Reclama cada premio|Claim each prize|Resgate cada prêmio',
    'Al llegar a cada meta, toca su casilla.|When you reach each goal, tap its box.|Ao chegar a cada meta, toque na casa dela.',
    'Hazlo antes de que termine la cuenta atrás.|Do it before the countdown ends.|Faça isso antes de a contagem terminar.',
    '¡Todos los premios alcanzados!|All prizes reached!|Todos os prêmios alcançados!',
    'Estos artículos se compran con tus monedas y solo están a la venta mientras dura el evento.|These items cost coins and are only on sale during the event.|Estes itens custam moedas e só ficam à venda durante o evento.',
    'Lo que compres es tuyo para siempre.|Whatever you buy is yours forever.|O que você comprar é seu para sempre.',
    'No hay eventos en curso|No events right now|Nenhum evento no momento',
    'Los eventos aparecen aquí con sus misiones y premios.|Events appear here with their missions and prizes.|Os eventos aparecem aqui com suas missões e prêmios.',
    'Mientras tanto, completa las misiones diarias.|Meanwhile, complete the daily missions.|Enquanto isso, complete as missões diárias.',
    'Los eventos especiales están en pausa por ahora.|Special events are paused for now.|Os eventos especiais estão em pausa por enquanto.',
    'Este evento ya terminó|This event is over|Este evento já terminou',
    'Esta recompensa todavía no está lista|This reward is not ready yet|Esta recompensa ainda não está pronta',
    'Ya estás usando este mapa|You are already using this map|Você já está usando este mapa',
    'Cumple las misiones y reclama tus premios.|Complete the missions and claim your prizes.|Cumpra as missões e resgate seus prêmios.',
    'Celebración por tiempo limitado con premios especiales.|Limited-time celebration with special prizes.|Celebração por tempo limitado com prêmios especiais.',
    'Ventajas que se activan solas mientras dura.|Perks that switch on by themselves while it lasts.|Vantagens que se ativam sozinhas enquanto durar.',
    'Todos los jugadores suman juntos para ganar premios.|All players add up together to win prizes.|Todos os jogadores somam juntos para ganhar prêmios.',
    'Se repite cada día|Repeats every day|Repete todos os dias',
    'Cada partida que alguien termina suma 1.|Every game someone finishes adds 1.|Cada partida que alguém termina soma 1.',
    'Cada tubo que cruza cualquier jugador suma 1.|Every pipe any player crosses adds 1.|Cada tubo que qualquer jogador cruza soma 1.',
    'Cada moneda que recoge cualquier jugador en vuelo suma 1.|Every coin any player collects in flight adds 1.|Cada moeda que qualquer jogador coleta em voo soma 1.',
    'Cada vuelo que termines suma 1, en cualquier modo.|Every flight you finish adds 1, in any mode.|Cada voo que você termina soma 1, em qualquer modo.',
    'Pasa por el hueco sin chocar.|Go through the gap without crashing.|Passe pelo vão sem bater.',
    'Se suman los tubos de todas tus partidas.|Pipes from all your games add up.|Somam-se os tubos de todas as suas partidas.',
    'Toca las monedas mientras vuelas.|Touch coins while you fly.|Toque nas moedas enquanto voa.',
    'Las de premios no cuentan.|Coins from prizes do not count.|As de prêmios não contam.',
    'Se suman los metros de todos tus vuelos.|Meters from all your flights add up.|Somam-se os metros de todos os seus voos.',
    'Tiene que ser en un solo vuelo.|It has to be in a single flight.|Tem que ser em um único voo.',
    'Cuenta tu mejor marca durante el evento.|Your best score during the event counts.|Vale sua melhor marca durante o evento.',
    'Se suma el tiempo de todos tus vuelos.|Time from all your flights adds up.|Soma-se o tempo de todos os seus voos.',
    'Deja atrás a los enemigos que aparecen en vuelo sin chocar con ellos.|Leave behind the enemies you meet in flight without crashing into them.|Deixe para trás os inimigos que aparecem em voo sem bater neles.',
    'Cruza todos los tubos del jefe.|Cross all the boss pipes.|Cruze todos os tubos do chefe.',
    'En el modo Jefe aparecen más seguido.|They appear more often in Boss mode.|No modo Chefe eles aparecem mais.',
    'Atrapa las burbujas de poder que flotan entre los tubos.|Catch the power bubbles floating between the pipes.|Pegue as bolhas de poder que flutuam entre os tubos.',
    'Son las monedas grandes.|They are the big coins.|São as moedas grandes.',
    'Aparecen de vez en cuando en vuelo.|They show up now and then in flight.|Aparecem de vez em quando em voo.',
    'Equípalas en el inventario.|Equip them in your inventory.|Equipe-as no inventário.',
    'Cada una que se gaste en vuelo suma 1.|Each one used in flight adds 1.|Cada uma usada em voo soma 1.',
    'Entra a una sala o a la Arena y termina la partida.|Join a room or the Arena and finish the match.|Entre em uma sala ou na Arena e termine a partida.',
    'Queda en primer lugar en una sala o en la Arena.|Finish first in a room or the Arena.|Fique em primeiro lugar em uma sala ou na Arena.',
    'Cumple misiones en la sección Misiones y reclama su premio.|Complete missions in the Missions section and claim their prize.|Cumpra missões na seção Missões e resgate o prêmio.',
    'Entra cada día y recoge tu regalo en la portada.|Come back every day and collect your gift on the home screen.|Entre todos os dias e pegue seu presente na tela inicial.',
    // Torneos (js/tour.js, js/ui.js)
    'Torneo|Tournament|Torneio', 'Torneos|Tournaments|Torneios', 'TORNEOS|TOURNAMENTS|TORNEIOS', 'Cada semana|Every week|Toda semana', 'Empieza en|Starts in|Começa em',
    'Todos vuelan el mismo recorrido|Everyone flies the same course|Todos voam no mesmo percurso', 'Gana quien llegue más lejos|Whoever gets furthest wins|Vence quem chegar mais longe',
    'Resultado de la última edición|Result of the last edition|Resultado da última edição', 'Esta vez no participaste|You did not take part this time|Desta vez você não participou',
    'Reclamar premio|Claim prize|Resgatar prêmio', 'Tus intentos|Your attempts|Suas tentativas', 'Tu mejor marca|Your best score|Sua melhor marca', 'Tu puesto|Your place|Sua posição',
    'No puedes participar en este torneo|You cannot take part in this tournament|Você não pode participar deste torneio',
    'Necesitas conexión para competir|You need to be online to compete|Você precisa de conexão para competir',
    'Preparando|Getting ready|Preparando', 'Sin intentos en esta edición|No attempts left in this edition|Sem tentativas nesta edição',
    'El mismo recorrido para todos|The same course for everyone|O mesmo percurso para todos',
    'Los tubos salen en el mismo orden para cada jugador|Pipes come in the same order for every player|Os tubos saem na mesma ordem para cada jogador',
    'Tu ave, tus mejoras y tus herramientas no dan ventaja|Your bird, upgrades and tools give no advantage|Sua ave, melhorias e ferramentas não dão vantagem',
    'Tienes 1 intento|You have 1 attempt|Você tem 1 tentativa', 'Cada intento se gasta al empezar a volar, aunque salgas antes|Each attempt is used when you start flying, even if you quit|Cada tentativa é gasta ao começar a voar, mesmo que você saia antes',
    'Cuenta tu mejor marca|Your best score counts|Vale sua melhor marca', 'Gana por puesto|Win by place|Ganhe pela posição',
    'Al terminar, vuelve aquí y reclama tu premio|When it ends, come back here and claim your prize|Ao terminar, volte aqui e resgate seu prêmio',
    'Los empates comparten puesto|Ties share the same place|Empates dividem a posição',
    'Cómo se juega|How to play|Como se joga', 'Premios|Prizes|Prêmios',
    'Vuelo libre|Free flight|Voo livre', 'Jefes|Bosses|Chefes', 'Viento|Wind|Vento',
    'Con enemigos|With enemies|Com inimigos', 'Sin enemigos|No enemies|Sem inimigos', 'Con poderes|With powers|Com poderes', 'Sin poderes|No powers|Sem poderes',
    'Todos los demás|Everyone else|Todos os demais', 'Todos los que puntúen|Everyone who scores|Todos que pontuarem', 'Tabla en vivo|Live table|Tabela ao vivo',
    'Todavía no hay marcas|No scores yet|Ainda não há marcas', 'Sé el primero|Be the first|Seja o primeiro',
    'No hay torneos ahora mismo|There are no tournaments right now|Não há torneios agora', 'Cuando empiece uno lo verás aquí y en la portada|When one starts you will see it here and on the home screen|Quando um começar você o verá aqui e na tela inicial',
    'Este premio ya no está disponible|This prize is no longer available|Este prêmio não está mais disponível', 'Ya usaste todos tus intentos|You have used all your attempts|Você já usou todas as suas tentativas',
    'No se pudo empezar: revisa tu conexión. No gastaste ningún intento|Could not start: check your connection. No attempt was used|Não foi possível começar: verifique sua conexão. Nenhuma tentativa foi gasta',
    'El torneo terminó antes de este vuelo|The tournament ended before this flight|O torneio terminou antes deste voo', 'Tu marca se subirá cuando vuelva la conexión|Your score will upload when you are back online|Sua marca será enviada quando a conexão voltar',
    'Ver torneos|See tournaments|Ver torneios', 'Torneo · mismo recorrido para todos|Tournament · same course for everyone|Torneio · mesmo percurso para todos',
    'Compite con el mismo recorrido y gana premios por puesto|Compete on the same course and win prizes by place|Compita no mesmo percurso e ganhe prêmios por posição',
  ];
  var PATTERNS = [
    [/^Nv\. (\d+)$/, 'Lv. $1', 'Nv. $1'], [/^Nivel (\d+)$/, 'Level $1', 'Nível $1'],
    [/^(\d+) días?$/, '$1 day(s)', '$1 dia(s)'], [/^Récord: (\d+)$/, 'Record: $1', 'Recorde: $1'],
    [/^Racha de (\d+) días?$/, '$1-day streak', 'Sequência de $1 dia(s)'], [/^(\d+) conectados de (\d+)$/, '$1 online of $2', '$1 online de $2'],
    [/^Amigos · (\d+) conectados de (\d+)$/, 'Friends · $1 online of $2', 'Amigos · $1 online de $2'],
    [/^(\d+) aves$/, '$1 birds', '$1 aves'], [/^(\d+) sombreros$/, '$1 hats', '$1 chapéus'], [/^(\d+) estelas$/, '$1 trails', '$1 rastros'],
    [/^(\d+) desbloqueados$/, '$1 unlocked', '$1 desbloqueados'], [/^(\d+) listas$/, '$1 ready', '$1 prontas'], [/^(\d+)\/(\d+) reclamadas$/, '$1/$2 claimed', '$1/$2 resgatadas'],
    [/^Quedan (.+)$/, '$1 left', 'Restam $1'], [/^(\d+) aleteos$/, '$1 flaps', '$1 batidas'], [/^(\d+) tubos$/, '$1 pipes', '$1 tubos'],
    [/^(\d+) novedades? sin leer$/, '$1 unread news item(s)', '$1 novidade(s) não lida(s)'],
    [/^(\d+) misión(?:es)? por reclamar$/, '$1 mission(s) to claim', '$1 missão(ões) para resgatar'],
    [/^Desafío diario sin jugar · hasta (\d+) monedas$/, 'Daily challenge not played · up to $1 coins', 'Desafio diário não jogado · até $1 moedas'],
    [/^Racha de (\d+) días? · día (\d)\/7: \+(\d+) /, '$1-day streak · day $2/7: +$3 ', 'Sequência de $1 dia(s) · dia $2/7: +$3 '],
    [/^Pío Vuelo v([\d.]+) · Temporada (\d+)/, 'Pío Vuelo v$1 · Season $2', 'Pío Vuelo v$1 · Temporada $2'],
    [/^([\d.,]+) eventos? en curso$/, '$1 event(s) on now', '$1 evento(s) em curso'],
    [/^([\d.,]+) premios? por reclamar$/, '$1 prize(s) to claim', '$1 prêmio(s) para resgatar'],
    [/^([\d.,]+) próximos?$/, '$1 coming up', '$1 em breve'],
    [/^Monedas x([\d.,]+)$/, 'Coins x$1', 'Moedas x$1'],
    [/^Experiencia x([\d.,]+)$/, 'Experience x$1', 'Experiência x$1'],
    [/^Mapa gratis: (.+)$/, 'Free map: $1', 'Mapa grátis: $1'],
    [/^Completa ([\d.,]+) misiones$/, 'Complete $1 missions', 'Complete $1 missões'],
    [/^Faltan ([\d.,]+) misiones$/, '$1 missions left', 'Faltam $1 missões'],
    [/^Se repite cada ([\d.,]+) días$/, 'Repeats every $1 days', 'Repete a cada $1 dias'],
    [/^Evento de (.+)$/, '$1 event', 'Evento de $1'],
    [/^Te faltan ([\d.,]+) 🪙 para el próximo premio$/, '$1 🪙 to the next prize', 'Faltam $1 🪙 para o próximo prêmio'],
    [/^([\d.,]+) monedas$/, '$1 coins', '$1 moedas'],
    [/^([\d.,]+) piezas?$/, '$1 part(s)', '$1 peça(s)'],
    [/^([\d.,]+) escudos?$/, '$1 shield(s)', '$1 escudo(s)'],
    [/^Misión de evento completada: (.+)$/, 'Event mission completed: $1', 'Missão de evento concluída: $1'],
    [/^([\d.,]+) misiones de evento completadas$/, '$1 event missions completed', '$1 missões de evento concluídas'],
    [/^Juega ([\d.,]+) partidas?$/, 'Play $1 game(s)', 'Jogue $1 partida(s)'],
    [/^Cruza ([\d.,]+) tubos?$/, 'Cross $1 pipe(s)', 'Cruze $1 tubo(s)'],
    [/^Recoge ([\d.,]+) monedas?$/, 'Collect $1 coin(s)', 'Colete $1 moeda(s)'],
    [/^Vuela ([\d.,]+) metros?$/, 'Fly $1 meter(s)', 'Voe $1 metro(s)'],
    [/^Consigue ([\d.,]+) puntos? en una partida$/, 'Score $1 point(s) in one game', 'Faça $1 ponto(s) em uma partida'],
    [/^Vuela ([\d.,]+) minutos?$/, 'Fly for $1 minute(s)', 'Voe $1 minuto(s)'],
    [/^Esquiva ([\d.,]+) enemigos?$/, 'Dodge $1 enemies', 'Desvie de $1 inimigo(s)'],
    [/^Vence a ([\d.,]+) jefes?$/, 'Defeat $1 boss(es)', 'Vença $1 chefe(s)'],
    [/^Recoge ([\d.,]+) poder(?:es)?$/, 'Collect $1 power(s)', 'Colete $1 poder(es)'],
    [/^Recoge ([\d.,]+) megamonedas?$/, 'Collect $1 mega coin(s)', 'Colete $1 megamoeda(s)'],
    [/^Usa ([\d.,]+) herramientas?$/, 'Use $1 tool(s)', 'Use $1 ferramenta(s)'],
    [/^Juega ([\d.,]+) partidas? multijugador$/, 'Play $1 multiplayer match(es)', 'Jogue $1 partida(s) multijogador'],
    [/^Gana ([\d.,]+) partidas? multijugador$/, 'Win $1 multiplayer match(es)', 'Vença $1 partida(s) multijogador'],
    [/^Completa ([\d.,]+) misión$/, 'Complete $1 mission', 'Complete $1 missão'],
    [/^Reclama ([\d.,]+) premios? diarios?$/, 'Claim $1 daily prize(s)', 'Resgate $1 prêmio(s) diário(s)'],
    [/^([\d.,]+) \/ ([\d.,]+) partidas jugadas$/, '$1 / $2 games played', '$1 / $2 partidas jogadas'],
    [/^([\d.,]+) \/ ([\d.,]+) tubos superados$/, '$1 / $2 pipes crossed', '$1 / $2 tubos cruzados'],
    [/^([\d.,]+) \/ ([\d.,]+) monedas recogidas$/, '$1 / $2 coins collected', '$1 / $2 moedas coletadas'],
    [/^Tienes (\d+) premios? de evento por reclamar$/, 'You have $1 event prize(s) to claim', 'Você tem $1 prêmio(s) de evento para resgatar'],
    [/^Quedaste en el puesto (\d+)$/, 'You finished in place $1', 'Você ficou na posição $1'],
    [/^con ([\d.,]+) puntos$/, 'with $1 points', 'com $1 pontos'],
    [/^Volar: intento (\d+) de (\d+)$/, 'Fly: attempt $1 of $2', 'Voar: tentativa $1 de $2'],
    [/^Tienes (\d+) intentos$/, 'You have $1 attempts', 'Você tem $1 tentativas'],
    [/^Puesto (\d+)$/, 'Place $1', 'Posição $1'],
    [/^Puestos (\d+) a (\d+)$/, 'Places $1 to $2', 'Posições $1 a $2'],
    [/^Intento (\d+) de (\d+): (\d+) puntos · mejor marca (\d+)$/, 'Attempt $1 of $2: $3 points · best $4', 'Tentativa $1 de $2: $3 pontos · melhor marca $4'],
    [/^Torneo · te quedan? (\d+) intentos? · termina en (.+)$/, 'Tournament · $1 attempt(s) left · ends in $2', 'Torneio · $1 tentativa(s) restante(s) · termina em $2'],
    [/^Torneo · ya jugaste tus intentos · termina en (.+)$/, 'Tournament · no attempts left · ends in $1', 'Torneio · sem tentativas · termina em $1'],
  ];
  var DICT = { en: {}, pt: {} };
  RAW.forEach(function (line) {
    var p = line.split('|');
    if (p.length < 3) return;
    var k = core(p[0]);
    DICT.en[k] = p[1].replace(/[.!?…]+$/, '');
    DICT.pt[k] = p[2].replace(/[.!?…]+$/, '');
  });
  function core(s) {
    return String(s).replace(/\s+/g, ' ').trim().replace(/^[^\p{L}¡¿0-9]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '').replace(/^[¡¿]/, '');
  }
  var lang = 'es';
  try {
    lang = localStorage.getItem('pv_lang') || '';
  } catch (e) {}
  if (lang !== 'es' && lang !== 'en' && lang !== 'pt') {
    var nav = String((navigator.language || 'es')).toLowerCase();
    lang = nav.indexOf('pt') === 0 ? 'pt' : nav.indexOf('es') === 0 ? 'es' : 'en';
  }
  // El marcador y las monedas cambian sin parar: cada texto se traduce una sola vez.
  var memo = new Map();
  function trString(str, L) {
    var k = L + str;
    var hit = memo.get(k);
    if (hit !== undefined) return hit;
    if (memo.size > 4000) memo.clear();
    hit = /\p{L}/u.test(str) ? translate(str, L) : null;
    memo.set(k, hit);
    return hit;
  }
  function translate(str, L) {
    var lead = (str.match(/^[\s\u200b]*[^\p{L}¡¿0-9]*/u) || [''])[0];
    var rest = str.slice(lead.length);
    var tail = (rest.match(/[^\p{L}\p{N}]*$/u) || [''])[0];
    var mid = rest.slice(0, rest.length - tail.length);
    if (!mid) return null;
    var key = core(mid);
    var d = DICT[L];
    var t = d[key];
    if (t === undefined) {
      for (var i = 0; i < PATTERNS.length; i++) {
        var m = PATTERNS[i][0].exec(mid.replace(/\s+/g, ' '));
        if (m) {
          t = mid.replace(/\s+/g, ' ').replace(PATTERNS[i][0], PATTERNS[i][L === 'en' ? 1 : 2]);
          break;
        }
      }
    }
    if (t === undefined) {
      var parts = mid.split(/(?<=[.!?])\s+/);
      if (parts.length > 1) {
        var any = false;
        var res = parts.map(function (pt) {
          var r = trString(pt, L);
          if (r) any = true;
          return r || pt;
        });
        if (any) return lead.replace(/[¡¿]/g, '') + res.join(' ') + tail;
      }
      return null;
    }
    var open = lead.replace(/[¡¿]/g, '');
    var close = tail.replace(/…$/, '…');
    return open + t + close;
  }
  var busy = false;
  var origText = new WeakMap();
  function doNode(n) {
    if (n.nodeType === 3) {
      var v = n.nodeValue;
      if (!v || !v.trim()) return;
      var saved = origText.get(n);
      if (saved && saved.out === v) v = saved.src;
      else if (saved) origText.delete(n);
      if (lang === 'es') {
        if (saved && saved.out === n.nodeValue) n.nodeValue = saved.src;
        return;
      }
      var out = trString(v, lang);
      if (out && out !== v) {
        origText.set(n, { src: v, out: out });
        n.nodeValue = out;
      }
    } else if (n.nodeType === 1) {
      var tag = n.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS' || n.hasAttribute('data-noi18n')) return;
      ['title', 'placeholder', 'aria-label'].forEach(function (a) {
        var val = n.getAttribute && n.getAttribute(a);
        if (!val) return;
        var key = '_o_' + a;
        var src = n[key] && n[key].out === val ? n[key].src : val;
        if (lang === 'es') {
          if (src !== val) n.setAttribute(a, src);
          return;
        }
        var o = trString(src, lang);
        if (o && o !== val) {
          n[key] = { src: src, out: o };
          n.setAttribute(a, o);
        }
      });
      for (var c = n.firstChild; c; c = c.nextSibling) doNode(c);
    }
  }
  function run(root) {
    if (busy) return;
    busy = true;
    try {
      doNode(root || document.body);
    } finally {
      busy = false;
    }
  }
  var pending = 0;
  function schedule() {
    if (pending) return;
    pending = setTimeout(function () {
      pending = 0;
      run(document.body);
    }, 60);
  }
  function init() {
    document.documentElement.lang = lang;
    run(document.body);
    new MutationObserver(function () {
      if (!busy) schedule();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  window.I18N = {
    get lang() {
      return lang;
    },
    set: function (l) {
      if (l !== 'es' && l !== 'en' && l !== 'pt') return;
      lang = l;
      try {
        localStorage.setItem('pv_lang', l);
      } catch (e) {}
      document.documentElement.lang = l;
      run(document.body);
    },
    tr: function (s) {
      return lang === 'es' ? s : trString(s, lang) || s;
    },
    refresh: function () {
      run(document.body);
    },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
