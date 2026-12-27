/**
 * Fine-art ASCII equine frames for Equus Radar.
 * Gait animation speed tracks live AI signal velocity (TROT -> CANTER -> GALLOP).
 */

export const GALLOP_FRAMES: string[] = [
  String.raw`               _.._
           .-'    '\
        .-'  o   .-'\   ~
       /   .'   /    ''.__.-._
      |  .'    |  ~       ~   '-.
      \  \     \    .-------.    \
       '. '-._  '-./         \    \
         '-.  '--.            \   |
            /  /  \          / \  \
           /  /    \        /   \  \
          /_/      /_/    /_/    \_\ `,
  String.raw`               _.._
           .-'    '\
        .-'  o   .-'\    ~
       /   .'   /    ''.__.-._
      |  .'    |    ~     ~   '-.
      \  \     \    .-------.    \
       '. '-._  '-./         \    \
         '-.  '--.            \   |
           /  /   \          | \  \
          |  /     \        /   \  |
          |_/       \_\    /_/   \_| `,
  String.raw`               _.._
           .-'    '\
        .-'  o   .-'\  ~
       /   .'   /    ''.__.-._
      |  .'    |  ~     ~     '-.
      \  \     \    .-------.    \
       '. '-._  '-./         \    \
         '-.  '--.            \   |
            \  \   \        /  /  /
             \  \   \      /  /  /
              \_\    \_\  /_/  /_/ `,
  String.raw`               _.._
           .-'    '\
        .-'  o   .-'\     ~
       /   .'   /    ''.__.-._
      |  .'    |     ~    ~   '-.
      \  \     \    .-------.    \
       '. '-._  '-./         \    \
         '-.  '--.            \   |
          /  /    \          / \  \
         /_/       \        /_/ \__\
                    \_\              `,
];

export const STANDING_EQUUS = String.raw`         ,
      _,,)\.~,,._
     (()'  '' )\))),,_
      |     \ ''((\)))),,_          ____
      |6'   |   ''((\())) "-.____.-"    '-.-,
      |    .'\    ''))))'                  \)))
      |   |   '.     ''                     ((((
      \, _)     \/                          |))))
       ''        |                          (((((
                 \                  |       ))))))
                  '|    |           ,\     /((((((
                   |   / '-.______.&  |   |  ))))))
                   |  |               |  |    '''''
                   |  |               |  |
                  _|  |_             _|  |_`;

export const COMPACT_EQUUS_CREST = String.raw`    _.,-'
  .' o   \___
 /  .'    ~  '-.
   /  /\    /\  \
  /_/  \_\/_/  \_\ `;

export const GAIT_INTERVAL_MS: Record<'TROT' | 'CANTER' | 'GALLOP', number> = {
  TROT: 680,
  CANTER: 380,
  GALLOP: 210,
};
