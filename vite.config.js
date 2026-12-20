import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  define: { __HOSTED__: JSON.stringify(process.env.VERCEL === "1") },
};
