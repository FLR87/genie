// Genie: the list of the built-in characters, in the order of their slots. The first start, the gallery's «Bring back» and the editor's «Reset» use it. No DOM.
const _R = (name, file) => (typeof module !== 'undefined' && module.exports ? require(file)[name] : null);
const BUILTIN = {
  jin: typeof jinCharacter !== 'undefined' ? jinCharacter : _R('jinCharacter', './character-jin.js'),
  marisol: typeof marisolCharacter !== 'undefined' ? marisolCharacter : _R('marisolCharacter', './character-marisol.js'),
  ruta: typeof rutaCharacter !== 'undefined' ? rutaCharacter : _R('rutaCharacter', './character-ruta.js'),
  mia: typeof miaCharacter !== 'undefined' ? miaCharacter : _R('miaCharacter', './character-mia.js'),
  kira: typeof kiraCharacter !== 'undefined' ? kiraCharacter : _R('kiraCharacter', './character-twins.js'),
  lara: typeof laraCharacter !== 'undefined' ? laraCharacter : _R('laraCharacter', './character-twins.js'),
  astra: typeof astraCharacter !== 'undefined' ? astraCharacter : _R('astraCharacter', './character-astra.js'),
};
// the wardrobe she starts with: descriptions only, drawn when he asks
const starterWardrobe = c => ({ items: [], outfits: ((c && c.outfits) || []).map(([name, desc], i) => ({ id: 'start' + i, name, desc })) });
if (typeof module !== 'undefined' && module.exports) module.exports = { BUILTIN, starterWardrobe };
