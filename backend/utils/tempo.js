const config = require("../config");

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

function dataValida(texto) {
    if (typeof texto !== "string" || !RE_DATA.test(texto)) return false;
    const d = new Date(`${texto}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

/** Data de hoje (AAAA-MM-DD) no fuso da operação, não no fuso do servidor. */
function hojeISO(agora = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: config.fusoHorario, year: "numeric", month: "2-digit", day: "2-digit"
    }).format(agora);
}

function somarDias(dataISO, dias) {
    const d = new Date(`${dataISO}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
}

/** Instante exato (Date) de uma data + horário "HH:MM" no fuso da operação. */
function instante(dataISO, horario) {
    const hhmmss = horario.length === 5 ? `${horario}:00` : horario;
    return new Date(`${dataISO}T${hhmmss}${config.fusoOffset}`);
}

module.exports = { dataValida, hojeISO, somarDias, instante };
