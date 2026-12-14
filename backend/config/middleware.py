"""Middleware CORS liviano para permitir peticiones desde Capacitor y navegador."""

from django.http import HttpResponse


class CorsMiddleware:
    """Agrega cabeceras CORS y responde solicitudes preflight OPTIONS."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method == 'OPTIONS':
            response = HttpResponse(status=204)
        else:
            response = self.get_response(request)

        origin = request.headers.get('Origin')
        response['Access-Control-Allow-Origin'] = origin if origin else '*'
        response['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        response['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        response['Vary'] = 'Origin'
        return response
