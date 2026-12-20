import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter, RouterProvider } from "react-router-dom"
import Layout from "./components/Layout"
import Home from "./pages/Home"
import Projects from "./pages/Projects"
import Project from "./pages/Project"
import Beyond from "./pages/Beyond"
import NotFound from "./pages/NotFound"
import { stillPicture } from "./lib/skyline"
import "./styles.css"
import "./components.css"

const router = createBrowserRouter([
    // the home page is its own sidebar-split shell, not the shared Nav/footer Layout
    { path: "/", element: <Home /> },
    {
        element: <Layout />,
        children: [
            { path: "/projects", element: <Projects /> },
            { path: "/projects/:slug", element: <Project /> },
            { path: "/beyond", element: <Beyond /> },
            { path: "*", element: <NotFound /> },
        ],
    },
])

const render = () =>
    createRoot(document.getElementById("root")!).render(
        <StrictMode>
            <RouterProvider router={router} />
        </StrictMode>
    )

// the home page waits for the banner picture and the name's font, so everything appears in one paint;
// a slow or failed download never holds the page back for more than 1.5 seconds
if (location.pathname === "/") {
    const picture = new Image()
    picture.src = stillPicture()
    Promise.race([
        Promise.allSettled([picture.decode(), document.fonts.load("1em Michroma")]),
        new Promise((done) => setTimeout(done, 1500)),
    ]).then(render)
} else render()
