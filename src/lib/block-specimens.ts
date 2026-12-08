export interface BlockSpecimen {
  code: string;
  id: string;
  top: string;
  side: string;
  bottom: string;
  tintTop?: string;
}

export const BLOCK_SPECIMENS: readonly BlockSpecimen[] = [
  {
    code: '01',
    id: 'GRASS_BLOCK',
    top: 'block_top.png',
    side: 'block_side.png',
    bottom: 'dirt.png',
    tintTop: '#7cbd6b',
  },
  {
    code: '02',
    id: 'DIAMOND_BLOCK',
    top: 'diamond_block.png',
    side: 'diamond_block.png',
    bottom: 'diamond_block.png',
  },
  {
    code: '03',
    id: 'CRAFTING_TABLE',
    top: 'crafting_table_top.png',
    side: 'crafting_table_side.png',
    bottom: 'oak_planks.png',
  },
  {
    code: '04',
    id: 'REDSTONE_BLOCK',
    top: 'redstone_block.png',
    side: 'redstone_block.png',
    bottom: 'redstone_block.png',
  },
  {
    code: '05',
    id: 'TNT_BLOCK',
    top: 'TNT_top.png',
    side: 'TNT_side.png',
    bottom: 'TNT_bottom.png',
  },
];
