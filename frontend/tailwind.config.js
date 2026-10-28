/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Blue / white / purple palette
        brand: {
          50: '#eef4ff',
          100: '#dbe6ff',
          500: '#3b6fe0',
          600: '#2f59c4',
          700: '#26469b',
          900: '#172a5e',
        },
        accent: {
          100: '#ede9fe',
          500: '#7c5cf0',
          600: '#6841dd',
        },
      },
    },
  },
  plugins: [],
};
