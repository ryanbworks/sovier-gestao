import { auth } from "@/servidor/auth";

const responder = (pedido: Request) => auth().handler(pedido);

export { responder as GET, responder as POST };
