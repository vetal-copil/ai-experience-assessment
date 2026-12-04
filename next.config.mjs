/** @type {import('next').NextConfig} */
export default {
  // Make the committed snapshot available to serverless functions.
  outputFileTracingIncludes: { '/api/**': ['./data/snapshot/**/*'] },
};
