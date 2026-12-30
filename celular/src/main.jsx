// O começo do app no celular: primeiro os dados (guardar.js), depois as telas.

import '../../src/estilos.css';
import './celular.css';
import './ponte.js';
import { preparar } from './guardar.js';

preparar()
  .then(() => import('./App.jsx'))
  .then(({ iniciar }) => iniciar(document.getElementById('raiz')));
