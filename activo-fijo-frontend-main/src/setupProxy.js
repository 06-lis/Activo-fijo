const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function(app) {
  const backendRoutes = [
    '/api',
    '/graphql',
    '/media',
    '/upload',
    '/upload_image',
    '/upload_ingreso_image',
    '/upload_baja',
    '/export_reporte_xlsx',
  ];

  backendRoutes.forEach(route => {
    app.use(
      route,
      createProxyMiddleware({
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      })
    );
  });
};
