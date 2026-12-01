import { supabase } from "./supabase.js";

const form = document.getElementById("login");
const erro = document.getElementById("erro");

supabase.auth.getSession().then(({ data }) => { if (data.session) location.replace("app.html"); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  erro.hidden = true;
  const { error } = await supabase.auth.signInWithPassword({
    email: form.email.value.trim(),
    password: form.senha.value,
  });
  if (error) { erro.textContent = "E-mail ou senha inválidos."; erro.hidden = false; return; }
  location.replace("app.html");
});
