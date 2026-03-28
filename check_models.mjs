import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = "AIzaSyBQOGcKxL8hmuELvYodDu4s6_9zCIo5fxQ";

async function run() {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    const data = await res.json();
    console.log(data);
  } catch (err) {
    console.error(err);
  }
}

run();
