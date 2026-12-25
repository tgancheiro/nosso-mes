/**
 * Escolha de horário com duas listas (hora e minuto), no lugar do campo de hora do sistema,
 * que no iPhone tem largura própria e saía para fora do quadro.
 * Os minutos vão de 10 em 10 porque os avisos são conferidos a cada 10 minutos.
 */
export default function SeletorHorario({ valor, desabilitado, aoMudar }: { valor: string; desabilitado?: boolean; aoMudar: (novo: string) => void }) {
  const [hora, minuto] = valor.split(':')
  const horas = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
  const minutos = ['00', '10', '20', '30', '40', '50']
  // Horário antigo fora da lista (ex.: 07:35) continua aparecendo até a pessoa trocar.
  if (!minutos.includes(minuto)) minutos.push(minuto)
  return (
    <div className="seletor-horario" role="group" aria-label="Horário do aviso">
      <select aria-label="Hora" value={hora} disabled={desabilitado} onChange={(e) => aoMudar(`${e.target.value}:${minuto}`)}>
        {horas.map((h) => (
          <option key={h} value={h}>
            {h} h
          </option>
        ))}
      </select>
      <span aria-hidden="true">:</span>
      <select aria-label="Minuto" value={minuto} disabled={desabilitado} onChange={(e) => aoMudar(`${hora}:${e.target.value}`)}>
        {minutos.sort().map((m) => (
          <option key={m} value={m}>
            {m} min
          </option>
        ))}
      </select>
    </div>
  )
}
