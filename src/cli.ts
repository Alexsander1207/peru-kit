import { ejecutar } from "./comandos.js";

ejecutar(process.argv.slice(2)).then(({ codigo, texto }) => {
  (codigo === 0 ? console.log : console.error)(texto);
  process.exitCode = codigo;
});
