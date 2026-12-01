export const reais = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBR = (iso) => iso.split("-").reverse().join("/");
export const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
