import { Tray } from "@/components/Tray";
import { EditMenu } from "./EditMenu";
import { FileMenu } from "./FileMenu";
import { ViewMenu } from "./ViewMenu";

/** The File, Edit and View menus, together in one tray. */
export const GeneralMenu = () => {
    return (
        <Tray>
            <FileMenu />
            <EditMenu />
            <ViewMenu />
        </Tray>
    );
};
