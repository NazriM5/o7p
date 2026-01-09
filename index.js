const axios = require("axios");
const inquirer = require("inquirer");
const chalk = require("chalk");
require("dotenv").config();

const API_KEY = process.env.ADAOTP_APIKEY;
const BASE_URL = "https://adaotp.com/api/v1";

if (!API_KEY || API_KEY === "ISI_APIKEY_KAMU") {
  console.log(chalk.red("❌ API KEY belum diisi di file .env"));
  process.exit(1);
}

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
});

const allowedServices = ["Ovo", "Gojek / Gopay", "Glovo"];

/* ================= API ================= */

async function getServices() {
  const res = await api.get(`/services?apikey=${API_KEY}`);
  return res.data.data;
}

async function getCountries(serviceId) {
  const res = await api.get(
    `/services/${serviceId}/countries?apikey=${API_KEY}`
  );
  return res.data.data.countries;
}

async function createOrder(serviceId, countryId) {
  const res = await api.post(
    `/orders?apikey=${API_KEY}&service_id=${serviceId}&country=${countryId}`
  );
  return res.data.data.results[0].order;
}

async function getActiveOrders() {
  const res = await api.get(`/orders/active?apikey=${API_KEY}`);
  return res.data.data.orders;
}

/* ================= MENU ================= */

async function pilihService() {
  const services = await getServices();

  const list = services
    .filter(s => allowedServices.includes(s.text))
    .map(s => ({
      name: s.text,
      value: s,
    }));

  const { service } = await inquirer.prompt([
    {
      type: "list",
      name: "service",
      message: "Pilih Service:",
      choices: list,
    },
  ]);

  return service;
}

async function pilihNegara(service) {
  const countries = await getCountries(service.id);

  const indo = countries
    .filter(c => c.iso === "ID" && c.available)
    .sort((a, b) => a.price - b.price);

  const choices = indo.map(c => ({
    name: `🇮🇩 Indonesia | ID ${c.id} | Rp ${c.price} | Stock ${c.stock}`,
    value: c,
  }));

  choices.unshift({ name: "⬅️ Kembali", value: null });

  const { country } = await inquirer.prompt([
    {
      type: "list",
      name: "country",
      message: "Pilih Nomor Indonesia (termurah di atas):",
      choices,
      pageSize: 10,
    },
  ]);

  return country;
}

/* ================= FLOW ================= */

async function main() {
  console.clear();
  console.log(chalk.cyan("=== ADA OTP BOT ===\n"));

  const service = await pilihService();
  console.log(chalk.green(`Service: ${service.text}\n`));

  while (true) {
    const country = await pilihNegara(service);
    if (!country) return main();

    console.log(chalk.yellow("\n⏳ Membuat order..."));

    const order = await createOrder(service.id, country.id);

    console.log(chalk.green("\n✅ ORDER BERHASIL\n"));
    console.log(`📱 Nomor     : ${order.number.formatted}`);
    console.log(`🆔 Order ID : ${order.id}`);
    console.log(`⏳ Expired  : ${order.expires_at}\n`);

    const { next } = await inquirer.prompt([
      {
        type: "list",
        name: "next",
        message: "Selanjutnya?",
        choices: [
          { name: "➕ Beli nomor lagi", value: "again" },
          { name: "⬅️ Ganti service", value: "back" },
          { name: "📩 Tunggu SMS (manual keluar)", value: "wait" },
        ],
      },
    ]);

    if (next === "back") return main();
    if (next === "wait") return tungguSMS();
  }
}

/* ================= WAIT OTP ================= */

function tungguSMS() {
  console.log(chalk.cyan("\n📩 Menunggu SMS OTP..."));
  console.log(chalk.gray("👉 Tekan CTRL + C untuk keluar manual\n"));

  setInterval(async () => {
    try {
      const orders = await getActiveOrders();
      orders.forEach(o => {
        if (o.has_sms && o.sms) {
          console.log(
            chalk.green(`📩 OTP MASUK | ${o.number} | ${o.sms}`)
          );
        }
      });
    } catch {}
  }, 5000);
}

/* ================= ERROR ================= */

process.on("unhandledRejection", err => {
  console.log(
    chalk.red("\n❌ ERROR"),
    err.response?.data || err.message
  );
});

/* ================= START ================= */

main();
