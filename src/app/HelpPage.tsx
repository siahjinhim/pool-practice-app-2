import { describePower, MAX_POWER } from "../table/strike"
import { powerToSpeed } from "../physics/simulate"

export function HelpPage() {
  return (
    <section className="page prose">
      <h1>Help</h1>
      <h2>Shot helper</h2>
      <ol>
        <li>Drag the cue ball and the numbered balls onto the table.</li>
        <li>Press Suggest a shot. The app always plays the lowest ball first.</li>
        <li>Aim the cue ball at the dashed ring, and copy the spin and power shown.</li>
        <li>If you miss the position, move the cue ball to where it stopped and ask again.</li>
      </ol>
      <p>
        Every line comes from a physics simulation of a 9 ft table with medium cloth. Real tables differ, so treat the paths
        as approximate. This is a practice tool, not for use during matches.
      </p>
      <h2>Spin</h2>
      <p>
        The red dot shows where your tip should meet the cue ball, seen from behind it. Three tips from the centre is the
        furthest safe hit.
      </p>
      <h2>Power</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Power</th>
            <th scope="col">Cue ball speed</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: MAX_POWER }, (_, i) => (
            <tr key={i}>
              <td>{describePower(i + 1)}</td>
              <td>{powerToSpeed(i + 1).toFixed(1)} metres a second</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Copy a table from a photo</h2>
      <ol>
        <li>On the shot helper page, press Copy a table from a photo.</li>
        <li>Say whether you stood at an end or a side of the table, then take or choose the photo.</li>
        <li>Tap the four corner pockets in the order shown.</li>
        <li>Tap where each ball touches the cloth, then choose its number. The magnifier helps you to be exact.</li>
        <li>Drag any ball that landed in the wrong place.</li>
      </ol>
      <p>The photo stays on your device unless you choose to attach it to a drill.</p>
      <h2>Drills</h2>
      <p>
        A drill holds the balls, your drawn paths, target zones, notes and a goal such as 7 out of 10. Open a drill to log
        each practice and see your history. Open in shot helper puts the same balls on the shot helper&apos;s table.
      </p>
      <h2>Your data</h2>
      <p>
        Without an account, drills, pictures and practice history stay in this browser on this device. Clearing the browser&apos;s
        site data deletes them, so use Export my drills now and then to keep a copy.
      </p>
      <h2>About</h2>
      <p>
        Free, open-source software under the GPL-3.0 licence. The ball physics is adapted from{" "}
        <a href="https://github.com/tailuge/billiards">tailuge/billiards</a>. The source code is on{" "}
        <a href="https://github.com/siahjinhim/pool-practice-app-2">GitHub</a>.
      </p>
    </section>
  )
}
