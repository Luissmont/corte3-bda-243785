'use client';
import { useState } from 'react';

type EstadoError = { tipo: 'permiso' | 'generico'; mensaje: string } | null;

export default function Vacunas() {
    const [vacunas, setVacunas] = useState<{ datos: any[]; fuente: string; latencia: string }>({
        datos: [],
        fuente: '',
        latencia: '0',
    });
    const [error, setError] = useState<EstadoError>(null);
    const [cargando, setCargando] = useState(false);

    const verVacunacion = async () => {
        setError(null);
        setVacunas({ datos: [], fuente: '', latencia: '0' });
        setCargando(true);
        try {
            const rol = localStorage.getItem('x_rol') || 'recepcion';
            const vetId = localStorage.getItem('x_vet_id') || '1';

            const inicio = performance.now();
            const res = await fetch('http://127.0.0.1:8000/vacunacion-pendiente', {
                headers: { 'X-Rol': rol, 'X-Vet-Id': vetId },
            });

            if (res.status === 403) {
                const data = await res.json();
                setError({ tipo: 'permiso', mensaje: data.detail || 'Sin permisos.' });
                return;
            }
            if (!res.ok) throw new Error(`Error del servidor: ${res.status}`);

            const data = await res.json();
            const fin = performance.now();

            setVacunas({
                datos: data.datos || [],
                fuente: data.fuente,
                latencia: (fin - inicio).toFixed(2),
            });
        } catch (err: any) {
            setError({ tipo: 'generico', mensaje: err.message });
        } finally {
            setCargando(false);
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold border-b pb-2">Pantalla 3: Vacunación Pendiente (Caché Redis)</h1>

            <button
                onClick={verVacunacion}
                disabled={cargando}
                className="bg-green-600 text-white px-6 py-2 rounded hover:bg-green-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {cargando ? 'Consultando...' : 'Consultar Lista'}
            </button>

            {error?.tipo === 'permiso' && (
                <div className="flex items-start gap-3 p-4 rounded-lg border-2 border-red-400 bg-red-50 text-red-800">
                    <div>
                        <p className="font-bold text-base">Acceso denegado por la base de datos</p>
                        <p className="text-sm mt-1">
                            El rol seleccionado no tiene los privilegios suficientes para ver este módulo.
                            Cambia de rol en la pantalla de <strong>Login</strong> e inténtalo de nuevo.
                        </p>
                        <p className="text-xs mt-2 font-mono opacity-70">{error.mensaje}</p>
                    </div>
                </div>
            )}

            {error?.tipo === 'generico' && (
                <div className="p-3 bg-red-100 text-red-700 rounded border border-red-300">
                    {error.mensaje}
                </div>
            )}

            {vacunas.fuente && (
                <div className="grid grid-cols-2 gap-4 text-center">
                    <div
                        className={`p-3 rounded-lg font-bold border ${vacunas.fuente === 'redis'
                            ? 'bg-orange-100 text-orange-800 border-orange-300'
                            : 'bg-blue-100 text-blue-800 border-blue-300'
                            }`}
                    >
                        Fuente: {vacunas.fuente.toUpperCase()}
                    </div>
                    <div className="p-3 bg-gray-100 text-gray-800 rounded-lg border font-mono font-semibold">
                        Latencia: {vacunas.latencia} ms
                    </div>
                </div>
            )}

            {!error && (
                <table className="w-full text-left border-collapse text-sm border">
                    <thead>
                        <tr className="bg-gray-200">
                            <th className="p-3 border">#</th>
                            <th className="p-3 border">Mascota</th>
                            <th className="p-3 border">Dueño</th>
                            <th className="p-3 border">Vacuna Pendiente</th>
                        </tr>
                    </thead>
                    <tbody>
                        {vacunas.datos.length === 0 && vacunas.fuente && (
                            <tr>
                                <td colSpan={4} className="p-4 text-center text-gray-500 italic">
                                    No hay mascotas con vacunación pendiente.
                                </td>
                            </tr>
                        )}
                        {vacunas.datos.map((v: any, idx: number) => (
                            <tr key={idx} className="border-b hover:bg-gray-50">
                                <td className="p-3 border text-gray-400">{v.mascota_id}</td>
                                <td className="p-3 border font-medium">{v.nombre_mascota}</td>
                                <td className="p-3 border">{v.nombre_dueno}</td>
                                <td className="p-3 border text-amber-700 font-medium">{v.nombre_vacuna}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}