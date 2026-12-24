// De onde vêm as imagens do mapa quando nenhum provedor foi contratado. A tela, o servidor e o uso sem internet leem daqui.
export const SATELITE_PADRAO =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false'
export const RELEVO_PADRAO = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
